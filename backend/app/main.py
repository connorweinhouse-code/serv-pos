from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Annotated, Literal
from uuid import UUID

from fastapi import (
    BackgroundTasks,
    Depends,
    FastAPI,
    HTTPException,
    Query,
    Response,
    WebSocket,
    WebSocketDisconnect,
)
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload
from sqlmodel import Session, col, select

from app.db import get_session, init_db
from app.models import (
    ACTIVE_STATUSES,
    COMPLETED_STATUSES,
    ALLOWED_TRANSITIONS,
    DiningTable,
    MenuItem,
    ModifierOption,
    Order,
    OrderEvent,
    OrderItem,
    OrderStatus,
    utcnow,
)
from app.realtime import manager
from app.schemas import (
    MenuCategory,
    MenuItemRead,
    ModifierRead,
    OrderCreate,
    OrderItemRead,
    OrderRead,
    StatusUpdate,
    TableRead,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(title="serv-pos", lifespan=lifespan)

SessionDep = Annotated[Session, Depends(get_session)]

# Load an order together with everything the response needs, in a few queries.
ORDER_LOAD_OPTIONS = (
    selectinload(Order.table),
    selectinload(Order.items).selectinload(OrderItem.menu_item),
    selectinload(Order.items).selectinload(OrderItem.modifiers),
)


def load_order(session: Session, order_id: str) -> Order | None:
    statement = select(Order).where(Order.id == order_id).options(*ORDER_LOAD_OPTIONS)
    return session.exec(statement).first()


def to_order_read(order: Order) -> OrderRead:
    return OrderRead(
        id=order.id,
        table_id=order.table_id,
        table_label=order.table.label,
        server_name=order.server_name,
        status=order.status,
        created_at=order.created_at,
        updated_at=order.updated_at,
        items=[
            OrderItemRead(
                id=item.id,
                menu_item_id=item.menu_item_id,
                name=item.menu_item.name,
                quantity=item.quantity,
                special_instructions=item.special_instructions,
                modifiers=[ModifierRead.model_validate(m) for m in item.modifiers],
            )
            for item in order.items
        ],
    )


async def broadcast_order(event_type: str, order: OrderRead) -> None:
    # Runs after the HTTP response is sent (via BackgroundTasks), on the event loop.
    await manager.broadcast({"type": event_type, "order": order.model_dump(mode="json")})


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()  # clients don't send anything we use; this waits for disconnect
    except WebSocketDisconnect:
        pass
    finally:
        manager.disconnect(websocket)


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/tables", response_model=list[TableRead])
def list_tables(session: SessionDep):
    return session.exec(select(DiningTable).order_by(DiningTable.id)).all()


@app.get("/api/menu", response_model=list[MenuCategory])
def get_menu(session: SessionDep):
    statement = select(MenuItem).options(selectinload(MenuItem.modifiers)).order_by(MenuItem.id)
    groups: dict[str, list[MenuItemRead]] = {}
    for item in session.exec(statement).all():
        groups.setdefault(item.category, []).append(MenuItemRead.model_validate(item))
    return [MenuCategory(category=name, items=items) for name, items in groups.items()]


@app.post("/api/orders", response_model=OrderRead, status_code=201)
def create_order(
    payload: OrderCreate, response: Response, background_tasks: BackgroundTasks, session: SessionDep
):
    order_id = str(payload.id)

    # Idempotency: a retry of an order we already have returns it unchanged.
    existing = load_order(session, order_id)
    if existing:
        response.status_code = 200
        return to_order_read(existing)

    if session.get(DiningTable, payload.table_id) is None:
        raise HTTPException(422, f"Table {payload.table_id} does not exist")

    menu_ids = {item.menu_item_id for item in payload.items}
    menu_items = {
        m.id: m for m in session.exec(select(MenuItem).where(col(MenuItem.id).in_(menu_ids))).all()
    }
    modifier_ids = {mid for item in payload.items for mid in item.modifier_option_ids}
    modifiers = {
        m.id: m
        for m in session.exec(select(ModifierOption).where(col(ModifierOption.id).in_(modifier_ids))).all()
    }

    now = utcnow()
    order = Order(
        id=order_id,
        table_id=payload.table_id,
        server_name=payload.server_name,
        status=OrderStatus.new,
        created_at=now,
        updated_at=now,
    )
    for line in payload.items:
        menu_item = menu_items.get(line.menu_item_id)
        if menu_item is None:
            raise HTTPException(422, f"Menu item {line.menu_item_id} does not exist")
        if not menu_item.available:
            raise HTTPException(422, f"{menu_item.name} is not available")

        chosen = []
        for mid in dict.fromkeys(line.modifier_option_ids):  # drop duplicates, keep order
            modifier = modifiers.get(mid)
            if modifier is None or modifier.menu_item_id != menu_item.id:
                raise HTTPException(422, f"Modifier {mid} does not belong to {menu_item.name}")
            chosen.append(modifier)

        order.items.append(
            OrderItem(
                menu_item_id=menu_item.id,
                quantity=line.quantity,
                special_instructions=line.special_instructions or None,
                modifiers=chosen,
            )
        )

    session.add(order)
    try:
        session.commit()
    except IntegrityError:
        # Two copies of the same order arrived at once and the other one won.
        session.rollback()
        existing = load_order(session, order_id)
        if existing is None:
            raise
        response.status_code = 200
        return to_order_read(existing)

    # Only a brand-new order is announced; idempotent replays above stay silent.
    created = to_order_read(load_order(session, order_id))
    background_tasks.add_task(broadcast_order, "order_created", created)
    return created


@app.get("/api/orders", response_model=list[OrderRead])
def list_orders(
    session: SessionDep,
    status: Annotated[
        Literal["active", "history", "completed"] | None,
        Query(
            description="active: new/in_progress/ready, oldest first. "
            "history: every status created since `since`, newest first. "
            "completed: ready/served, most recently finished first."
        ),
    ] = None,
    since: Annotated[
        datetime | None,
        Query(description="Only orders created at or after this time (ISO 8601). Required for history."),
    ] = None,
    server_name: Annotated[str | None, Query(description="Only this server's orders.")] = None,
    limit: Annotated[int | None, Query(ge=1, le=200, description="At most this many orders.")] = None,
):
    statement = select(Order).options(*ORDER_LOAD_OPTIONS)

    if status == "active":
        statement = statement.where(col(Order.status).in_(ACTIVE_STATUSES)).order_by(Order.created_at, Order.id)
    elif status == "history":
        if since is None:
            raise HTTPException(422, "status=history needs a `since` time, e.g. the start of today")
        statement = statement.order_by(col(Order.created_at).desc(), col(Order.id).desc())
    elif status == "completed":
        statement = statement.where(col(Order.status).in_(COMPLETED_STATUSES)).order_by(
            col(Order.updated_at).desc(), col(Order.id).desc()
        )
        limit = limit or 10
    else:
        statement = statement.order_by(Order.created_at, Order.id)

    if since is not None:
        statement = statement.where(Order.created_at >= as_utc(since))
    if server_name:
        statement = statement.where(Order.server_name == server_name)
    if limit:
        statement = statement.limit(limit)
    return [to_order_read(order) for order in session.exec(statement).all()]


def as_utc(value: datetime) -> datetime:
    # A time sent without an offset is taken to be UTC; others are converted to UTC.
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


@app.patch("/api/orders/{order_id}", response_model=OrderRead)
def update_order_status(
    order_id: UUID, payload: StatusUpdate, background_tasks: BackgroundTasks, session: SessionDep
):
    oid = str(order_id)
    order = session.get(Order, oid)
    if order is None:
        raise HTTPException(404, "Order not found")

    current, target = order.status, payload.status
    if target not in ALLOWED_TRANSITIONS[current]:
        raise HTTPException(409, f"Cannot change status from {current.value} to {target.value}")

    # Only update if the status is still what we just read, so two kitchen
    # screens pressing the same button can't both succeed.
    now = utcnow()
    result = session.execute(
        update(Order)
        .where(col(Order.id) == oid, col(Order.status) == current)
        .values(status=target, updated_at=now)
    )
    if result.rowcount == 0:
        session.rollback()
        raise HTTPException(409, "Order status was changed by someone else; reload and try again")

    session.add(OrderEvent(order_id=oid, from_status=current, to_status=target, at=now))
    session.commit()
    session.expire_all()
    updated = to_order_read(load_order(session, oid))
    background_tasks.add_task(broadcast_order, "order_updated", updated)
    return updated
