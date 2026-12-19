import os
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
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
from fastapi.responses import FileResponse
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload
from sqlmodel import Session, col, select

from app.db import engine, get_session, init_db
from app.models import (
    ACTIVE_STATUSES,
    COMPLETED_STATUSES,
    ALLOWED_TRANSITIONS,
    Category,
    DiningTable,
    MenuItem,
    ModifierOption,
    Order,
    OrderEvent,
    OrderItem,
    OrderItemModifier,
    OrderStatus,
    Server,
    utcnow,
)
from app.realtime import manager
from app.seed import seed
from app.schemas import (
    CategoryCreate,
    CategoryMove,
    CategoryUpdate,
    MenuCategory,
    MenuItemCreate,
    MenuItemRead,
    MenuItemUpdate,
    ModifierCreate,
    ModifierRead,
    ModifierUpdate,
    OrderCreate,
    OrderItemRead,
    OrderModifierRead,
    OrderRead,
    ServerRead,
    ServerWrite,
    StatusUpdate,
    TableCreate,
    TableRead,
    TableUpdate,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    # A brand-new database (e.g. the first deploy) gets the tables and sample menu.
    with Session(engine) as session:
        seed(session)
    yield


app = FastAPI(title="serv-pos", lifespan=lifespan)

# The furthest back an offline order may be backdated, so a broken phone can't
# claim an order was placed days ago.
MAX_PLACED_AGE_MS = 12 * 60 * 60 * 1000  # 12 hours

SessionDep = Annotated[Session, Depends(get_session)]

# Load an order together with everything the response needs, in a few queries.
ORDER_LOAD_OPTIONS = (
    selectinload(Order.table),
    selectinload(Order.items).selectinload(OrderItem.menu_item),
    selectinload(Order.items).selectinload(OrderItem.modifier_links).selectinload(OrderItemModifier.modifier),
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
        placed_at=order.placed_at,
        items=[
            OrderItemRead(
                id=item.id,
                menu_item_id=item.menu_item_id,
                name=item.menu_item.name,
                quantity=item.quantity,
                special_instructions=item.special_instructions,
                seat=item.seat,
                unit_price_cents=item.unit_price_cents,
                # Prices as they were when the order was placed, not today's menu prices.
                modifiers=[
                    OrderModifierRead(id=link.modifier.id, name=link.modifier.name, price_cents=link.price_cents)
                    for link in item.modifier_links
                ],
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


# ---- Tables and server names (the manager view) ----
# Every change sends the whole new list to all devices: the lists are short, and
# a device that applies a full list can't end up with a half-updated one.


def current_tables(session: Session) -> list[TableRead]:
    statement = select(DiningTable).where(DiningTable.removed == False).order_by(DiningTable.id)  # noqa: E712
    return [TableRead.model_validate(t) for t in session.exec(statement).all()]


def current_servers(session: Session) -> list[ServerRead]:
    statement = select(Server).order_by(Server.id)
    return [ServerRead.model_validate(s) for s in session.exec(statement).all()]


def announce_tables(session: Session, background_tasks: BackgroundTasks) -> None:
    tables = [t.model_dump() for t in current_tables(session)]
    background_tasks.add_task(manager.broadcast, {"type": "tables_updated", "tables": tables})


def announce_servers(session: Session, background_tasks: BackgroundTasks) -> None:
    servers = [s.model_dump() for s in current_servers(session)]
    background_tasks.add_task(manager.broadcast, {"type": "servers_updated", "servers": servers})


def check_table_label(session: Session, label: str, table_id: int | None = None) -> DiningTable | None:
    """409 if a visible table already has this label. Returns a removed table with it, if any."""
    for table in session.exec(select(DiningTable)).all():
        if table.id != table_id and table.label.lower() == label.lower():
            if not table.removed:
                raise HTTPException(409, f"There is already a table called {table.label}")
            return table
    return None


@app.get("/api/tables", response_model=list[TableRead])
def list_tables(session: SessionDep):
    return current_tables(session)


@app.post("/api/tables", response_model=TableRead, status_code=201)
def add_table(payload: TableCreate, background_tasks: BackgroundTasks, session: SessionDep):
    old = check_table_label(session, payload.label)
    if old is not None:
        # Re-adding a removed table's name brings that table back, so its old
        # orders and the new ones stay together.
        table = old
        table.removed = False
        table.seats = payload.seats
    else:
        table = DiningTable(label=payload.label, seats=payload.seats)
    session.add(table)
    session.commit()
    session.refresh(table)
    announce_tables(session, background_tasks)
    return table


@app.patch("/api/tables/{table_id}", response_model=TableRead)
def edit_table(table_id: int, payload: TableUpdate, background_tasks: BackgroundTasks, session: SessionDep):
    table = session.get(DiningTable, table_id)
    if table is None or table.removed:
        raise HTTPException(404, "Table not found")
    if payload.label is not None and payload.label != table.label:
        if check_table_label(session, payload.label, table_id) is not None:
            raise HTTPException(409, f"{payload.label} is the name of a removed table; add it back instead")
        table.label = payload.label
    if payload.seats is not None:
        table.seats = payload.seats
    session.add(table)
    session.commit()
    session.refresh(table)
    announce_tables(session, background_tasks)
    return table


@app.delete("/api/tables/{table_id}", status_code=204)
def remove_table(table_id: int, background_tasks: BackgroundTasks, session: SessionDep):
    table = session.get(DiningTable, table_id)
    if table is None or table.removed:
        raise HTTPException(404, "Table not found")
    active = session.exec(
        select(Order).where(Order.table_id == table_id, col(Order.status).in_(ACTIVE_STATUSES))
    ).all()
    if active:
        orders, them = ("order", "it") if len(active) == 1 else ("orders", "them")
        raise HTTPException(409, f"{table.label} has {len(active)} active {orders}. Serve or cancel {them} first.")
    table.removed = True
    session.add(table)
    session.commit()
    announce_tables(session, background_tasks)
    return Response(status_code=204)


def check_server_name(session: Session, name: str, server_id: int | None = None) -> None:
    for server in session.exec(select(Server)).all():
        if server.id != server_id and server.name.lower() == name.lower():
            raise HTTPException(409, f"{server.name} is already on the list")


@app.get("/api/servers", response_model=list[ServerRead])
def list_servers(session: SessionDep):
    return current_servers(session)


@app.post("/api/servers", response_model=ServerRead, status_code=201)
def add_server(payload: ServerWrite, background_tasks: BackgroundTasks, session: SessionDep):
    check_server_name(session, payload.name)
    server = Server(name=payload.name)
    session.add(server)
    session.commit()
    session.refresh(server)
    announce_servers(session, background_tasks)
    return server


@app.patch("/api/servers/{server_id}", response_model=ServerRead)
def rename_server(server_id: int, payload: ServerWrite, background_tasks: BackgroundTasks, session: SessionDep):
    server = session.get(Server, server_id)
    if server is None:
        raise HTTPException(404, "Server not found")
    check_server_name(session, payload.name, server_id)
    # Past orders keep the name they were sent under (orders store the name itself).
    server.name = payload.name
    session.add(server)
    session.commit()
    session.refresh(server)
    announce_servers(session, background_tasks)
    return server


@app.delete("/api/servers/{server_id}", status_code=204)
def remove_server(server_id: int, background_tasks: BackgroundTasks, session: SessionDep):
    server = session.get(Server, server_id)
    if server is None:
        raise HTTPException(404, "Server not found")
    session.delete(server)
    session.commit()
    announce_servers(session, background_tasks)
    return Response(status_code=204)


# ---- Menu ----
# The server app gets only what can be ordered (no archived categories, items or
# modifiers). The manager asks with include_archived=true to see and restore them.
# Archived rows are never deleted: past orders point at them.

MAX_PRICE_CENTS = 1_000_000  # $10,000: a typo guard
MAX_NAME_LENGTH = 60


def build_menu(session: Session, include_archived: bool = False) -> list[MenuCategory]:
    statement = (
        select(Category)
        .options(selectinload(Category.items).selectinload(MenuItem.modifiers))
        .order_by(Category.position, Category.id)
    )
    menu = []
    for category in session.exec(statement).all():
        if category.archived and not include_archived:
            continue
        items = []
        for item in category.items:
            if item.archived and not include_archived:
                continue
            read = MenuItemRead.model_validate(item)
            if not include_archived:
                read.modifiers = [m for m in read.modifiers if not m.archived]
            items.append(read)
        if items or include_archived:  # an empty category would be an empty tab on the phone
            menu.append(MenuCategory(id=category.id, category=category.name, archived=category.archived, items=items))
    return menu


def announce_menu(session: Session, background_tasks: BackgroundTasks) -> None:
    """Send every device the new menu after a manager edit (the whole menu: it's small)."""
    menu = [c.model_dump(mode="json") for c in build_menu(session)]
    background_tasks.add_task(manager.broadcast, {"type": "menu_updated", "menu": menu})


def clean_name(value: str | None, what: str) -> str:
    name = (value or "").strip()
    if not name:
        raise HTTPException(422, f"{what} name is required")
    if len(name) > MAX_NAME_LENGTH:
        raise HTTPException(422, f"{what} name is too long ({MAX_NAME_LENGTH} characters at most)")
    return name


def check_price(price_cents: int) -> int:
    if price_cents < 0:
        raise HTTPException(422, "Price can't be negative")
    if price_cents > MAX_PRICE_CENTS:
        raise HTTPException(422, "Price is too high")
    return price_cents


def clean_description(value: str | None) -> str | None:
    text_value = (value or "").strip()
    if len(text_value) > 300:
        raise HTTPException(422, "Description is too long (300 characters at most)")
    return text_value or None


def same_name(a: str, b: str) -> bool:
    return a.strip().lower() == b.strip().lower()


# Duplicate rule: no two *active* (not archived) categories with the same name, no
# two active items with the same name in one category, no two active modifiers
# with the same name on one item. Restoring an archived row checks the same rule.


def check_category_name(session: Session, name: str, category_id: int | None = None) -> None:
    for other in session.exec(select(Category).where(Category.archived == False)).all():  # noqa: E712
        if other.id != category_id and same_name(other.name, name):
            raise HTTPException(409, f"There is already a category called {other.name}")


def check_item_name(session: Session, name: str, category: Category, item_id: int | None = None) -> None:
    for other in category.items:
        if other.id != item_id and not other.archived and same_name(other.name, name):
            raise HTTPException(409, f"{category.name} already has an item called {other.name}")


def check_modifier_name(item: MenuItem, name: str, modifier_id: int | None = None) -> None:
    for other in item.modifiers:
        if other.id != modifier_id and not other.archived and same_name(other.name, name):
            raise HTTPException(409, f"{item.name} already has an option called {other.name}")


def get_category(session: Session, category_id: int) -> Category:
    category = session.exec(
        select(Category).where(Category.id == category_id).options(selectinload(Category.items))
    ).first()
    if category is None:
        raise HTTPException(404, "Category not found")
    return category


def get_menu_item(session: Session, item_id: int) -> MenuItem:
    item = session.exec(
        select(MenuItem).where(MenuItem.id == item_id).options(selectinload(MenuItem.modifiers))
    ).first()
    if item is None:
        raise HTTPException(404, "Menu item not found")
    return item


@app.get("/api/menu", response_model=list[MenuCategory])
def get_menu(session: SessionDep, include_archived: bool = False):
    return build_menu(session, include_archived)


@app.post("/api/categories", response_model=MenuCategory, status_code=201)
def add_category(payload: CategoryCreate, background_tasks: BackgroundTasks, session: SessionDep):
    name = clean_name(payload.name, "Category")
    check_category_name(session, name)
    last = session.exec(select(Category).order_by(col(Category.position).desc())).first()
    category = Category(name=name, position=(last.position + 1) if last else 0)
    session.add(category)
    session.commit()
    session.refresh(category)
    announce_menu(session, background_tasks)
    return MenuCategory(id=category.id, category=category.name, archived=category.archived, items=[])


@app.patch("/api/categories/{category_id}", response_model=MenuCategory)
def edit_category(
    category_id: int, payload: CategoryUpdate, background_tasks: BackgroundTasks, session: SessionDep
):
    category = get_category(session, category_id)
    name = clean_name(payload.name, "Category") if payload.name is not None else category.name
    becomes_active = payload.archived is False or (payload.archived is None and not category.archived)
    if becomes_active and (payload.name is not None or category.archived):
        check_category_name(session, name, category_id)
    category.name = name
    if payload.archived is not None:
        category.archived = payload.archived
    session.add(category)
    session.commit()
    announce_menu(session, background_tasks)
    return build_menu_category(session, category_id)


@app.post("/api/categories/{category_id}/move", response_model=list[MenuCategory])
def move_category(
    category_id: int, payload: CategoryMove, background_tasks: BackgroundTasks, session: SessionDep
):
    """Swap places with the neighbouring active category (archived ones keep theirs)."""
    active = session.exec(
        select(Category).where(Category.archived == False).order_by(Category.position, Category.id)  # noqa: E712
    ).all()
    index = next((i for i, c in enumerate(active) if c.id == category_id), None)
    if index is None:
        raise HTTPException(404, "Category not found (or archived)")
    other = index - 1 if payload.direction == "up" else index + 1
    if 0 <= other < len(active):
        # Renumber first, so equal positions (shouldn't happen, but cheap) can't make a swap a no-op.
        for position, category in enumerate(active):
            category.position = position
        active[index].position, active[other].position = active[other].position, active[index].position
        session.add_all(active)
        session.commit()
        announce_menu(session, background_tasks)
    return build_menu(session, include_archived=True)


def build_menu_category(session: Session, category_id: int) -> MenuCategory:
    return next(c for c in build_menu(session, include_archived=True) if c.id == category_id)


@app.post("/api/menu", response_model=MenuItemRead, status_code=201)
def add_menu_item(payload: MenuItemCreate, background_tasks: BackgroundTasks, session: SessionDep):
    category = get_category(session, payload.category_id)
    if category.archived:
        raise HTTPException(422, f"{category.name} is archived; restore it first")
    name = clean_name(payload.name, "Item")
    check_item_name(session, name, category)
    item = MenuItem(
        name=name,
        category_id=category.id,
        price_cents=check_price(payload.price_cents),
        description=clean_description(payload.description),
    )
    session.add(item)
    session.commit()
    announce_menu(session, background_tasks)
    return MenuItemRead.model_validate(get_menu_item(session, item.id))


@app.patch("/api/menu/{item_id}", response_model=MenuItemRead)
def update_menu_item(
    item_id: int, payload: MenuItemUpdate, background_tasks: BackgroundTasks, session: SessionDep
):
    # Two callers: the kitchen's "86" switch (only `available`) and the manager's
    # edits (any other field). POST /api/orders still rejects unavailable or archived items.
    item = get_menu_item(session, item_id)
    changes = payload.model_dump(exclude_unset=True)

    if "name" in changes:
        item.name = clean_name(payload.name, "Item")
    if "price_cents" in changes:
        item.price_cents = check_price(payload.price_cents)
    if "description" in changes:
        item.description = clean_description(payload.description)
    if payload.category_id is not None:
        item.category_id = payload.category_id
    if payload.archived is not None:
        item.archived = payload.archived
    if payload.available is not None:
        item.available = payload.available

    category = get_category(session, item.category_id)
    if category.archived and (payload.category_id is not None or payload.archived is False):
        raise HTTPException(422, f"{category.name} is archived; restore it first")
    if not item.archived and changes.keys() & {"name", "category_id", "archived"}:
        check_item_name(session, item.name, category, item.id)

    session.add(item)
    session.commit()
    session.refresh(item)
    updated = MenuItemRead.model_validate(get_menu_item(session, item.id))
    if changes.keys() == {"available"}:
        # Just the 86 switch: the small message every app version understands.
        background_tasks.add_task(
            manager.broadcast, {"type": "menu_item_updated", "item": updated.model_dump(mode="json")}
        )
    else:
        announce_menu(session, background_tasks)
    return updated


@app.post("/api/menu/{item_id}/modifiers", response_model=ModifierRead, status_code=201)
def add_modifier(item_id: int, payload: ModifierCreate, background_tasks: BackgroundTasks, session: SessionDep):
    item = get_menu_item(session, item_id)
    name = clean_name(payload.name, "Option")
    check_modifier_name(item, name)
    modifier = ModifierOption(menu_item_id=item.id, name=name, price_cents=check_price(payload.price_cents))
    session.add(modifier)
    session.commit()
    session.refresh(modifier)
    announce_menu(session, background_tasks)
    return modifier


@app.patch("/api/modifiers/{modifier_id}", response_model=ModifierRead)
def edit_modifier(
    modifier_id: int, payload: ModifierUpdate, background_tasks: BackgroundTasks, session: SessionDep
):
    modifier = session.get(ModifierOption, modifier_id)
    if modifier is None:
        raise HTTPException(404, "Option not found")
    changes = payload.model_dump(exclude_unset=True)
    if "name" in changes:
        modifier.name = clean_name(payload.name, "Option")
    if "price_cents" in changes:
        modifier.price_cents = check_price(payload.price_cents)
    if payload.archived is not None:
        modifier.archived = payload.archived
    if not modifier.archived and changes.keys() & {"name", "archived"}:
        check_modifier_name(get_menu_item(session, modifier.menu_item_id), modifier.name, modifier.id)
    session.add(modifier)
    session.commit()
    session.refresh(modifier)
    announce_menu(session, background_tasks)
    return modifier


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

    table = session.get(DiningTable, payload.table_id)
    if table is None:
        raise HTTPException(422, f"Table {payload.table_id} does not exist")
    if table.removed:
        raise HTTPException(422, f"{table.label} has been removed by the manager")

    menu_ids = {item.menu_item_id for item in payload.items}
    menu_items = {
        m.id: m
        for m in session.exec(
            select(MenuItem).where(col(MenuItem.id).in_(menu_ids)).options(selectinload(MenuItem.category))
        ).all()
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
        placed_at=now - timedelta(milliseconds=min(payload.placed_ms_ago, MAX_PLACED_AGE_MS)),
    )
    for line in payload.items:
        menu_item = menu_items.get(line.menu_item_id)
        if menu_item is None:
            raise HTTPException(422, f"Menu item {line.menu_item_id} does not exist")
        if menu_item.archived or menu_item.category.archived:
            raise HTTPException(422, f"{menu_item.name} is no longer on the menu")
        if not menu_item.available:
            raise HTTPException(422, f"{menu_item.name} is not available")
        if line.seat is not None and line.seat > table.seats:
            raise HTTPException(422, f"{table.label} has {table.seats} seats, not seat {line.seat}")

        chosen = []
        for mid in dict.fromkeys(line.modifier_option_ids):  # drop duplicates, keep order
            modifier = modifiers.get(mid)
            if modifier is None or modifier.menu_item_id != menu_item.id:
                raise HTTPException(422, f"Modifier {mid} does not belong to {menu_item.name}")
            if modifier.archived:
                raise HTTPException(422, f"{modifier.name} is no longer offered for {menu_item.name}")
            # Remember the price now, so later price changes don't alter this order.
            chosen.append(OrderItemModifier(modifier_option_id=modifier.id, price_cents=modifier.price_cents))

        order.items.append(
            OrderItem(
                menu_item_id=menu_item.id,
                quantity=line.quantity,
                special_instructions=line.special_instructions or None,
                seat=line.seat,
                unit_price_cents=menu_item.price_cents,
                modifier_links=chosen,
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
            description="active: new/in_progress/ready, oldest placed first. "
            "history: every status placed since `since`, newest first. "
            "completed: ready/served, most recently finished first."
        ),
    ] = None,
    since: Annotated[
        datetime | None,
        Query(description="Only orders placed at or after this time (ISO 8601). Required for history."),
    ] = None,
    server_name: Annotated[str | None, Query(description="Only this server's orders.")] = None,
    limit: Annotated[int | None, Query(ge=1, le=200, description="At most this many orders.")] = None,
):
    statement = select(Order).options(*ORDER_LOAD_OPTIONS)

    if status == "active":
        statement = statement.where(col(Order.status).in_(ACTIVE_STATUSES)).order_by(Order.placed_at, Order.id)
    elif status == "history":
        if since is None:
            raise HTTPException(422, "status=history needs a `since` time, e.g. the start of today")
        statement = statement.order_by(col(Order.placed_at).desc(), col(Order.id).desc())
    elif status == "completed":
        statement = statement.where(col(Order.status).in_(COMPLETED_STATUSES)).order_by(
            col(Order.updated_at).desc(), col(Order.id).desc()
        )
        limit = limit or 10
    else:
        statement = statement.order_by(Order.placed_at, Order.id)

    if since is not None:
        statement = statement.where(Order.placed_at >= as_utc(since))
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


@app.get("/api/orders/{order_id}", response_model=OrderRead)
def get_order(order_id: UUID, session: SessionDep):
    # Used by the kitchen to see an order's real status after a 409 conflict.
    order = load_order(session, str(order_id))
    if order is None:
        raise HTTPException(404, "Order not found")
    return to_order_read(order)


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


# --- The built React app (frontend/dist), served from the same address as the API ---

FRONTEND_DIST = Path(os.environ.get("FRONTEND_DIST", Path(__file__).resolve().parents[2] / "frontend" / "dist"))
NO_CACHE = {"Cache-Control": "no-cache"}  # always check for a newer copy of these files


@app.api_route("/api/{path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"], include_in_schema=False)
def api_not_found(path: str):
    # Unknown /api addresses get a JSON 404 instead of the React page below.
    raise HTTPException(404, "Not found")


@app.api_route("/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
def frontend(path: str):
    if not FRONTEND_DIST.is_dir():
        raise HTTPException(404, "Front end not built. Run `npm run build` in frontend/.")

    file = (FRONTEND_DIST / path).resolve()
    if path and file.is_file() and file.is_relative_to(FRONTEND_DIST.resolve()):
        if path.startswith("assets/"):
            # Vite puts a content hash in these names, so they can be cached forever.
            return FileResponse(file, headers={"Cache-Control": "public, max-age=31536000, immutable"})
        return FileResponse(file, headers=NO_CACHE)

    # Any other address (/server/tables, /kitchen, ...) is a front-end route: send the app.
    return FileResponse(FRONTEND_DIST / "index.html", headers=NO_CACHE)
