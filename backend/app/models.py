from datetime import datetime, timezone
from enum import Enum

from sqlmodel import Field, Relationship, SQLModel


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class OrderStatus(str, Enum):
    new = "new"
    in_progress = "in_progress"
    ready = "ready"
    served = "served"
    cancelled = "cancelled"


ACTIVE_STATUSES = (OrderStatus.new, OrderStatus.in_progress, OrderStatus.ready)
COMPLETED_STATUSES = (OrderStatus.ready, OrderStatus.served)

# The only moves allowed. Anything not listed (skipping, or out of cancelled)
# is rejected. The single backward move is the kitchen's "Recall": a ready or
# served order goes back to in_progress (e.g. a dish has to be remade).
ALLOWED_TRANSITIONS: dict[OrderStatus, set[OrderStatus]] = {
    OrderStatus.new: {OrderStatus.in_progress, OrderStatus.cancelled},
    OrderStatus.in_progress: {OrderStatus.ready},
    OrderStatus.ready: {OrderStatus.served, OrderStatus.in_progress},
    OrderStatus.served: {OrderStatus.in_progress},
    OrderStatus.cancelled: set(),
}


class DiningTable(SQLModel, table=True):
    __tablename__ = "dining_tables"

    id: int | None = Field(default=None, primary_key=True)
    label: str = Field(unique=True)
    seats: int
    # The manager "removes" a table by hiding it, not deleting it: past orders
    # still point at it and keep showing its name.
    removed: bool = False


class Server(SQLModel, table=True):
    """A server name the server app offers on its "Who's working?" screen."""

    __tablename__ = "servers"

    id: int | None = Field(default=None, primary_key=True)
    name: str = Field(unique=True)


class MenuItem(SQLModel, table=True):
    __tablename__ = "menu_items"

    id: int | None = Field(default=None, primary_key=True)
    name: str
    category: str = Field(index=True)
    price_cents: int
    available: bool = True

    modifiers: list["ModifierOption"] = Relationship(
        back_populates="menu_item",
        sa_relationship_kwargs={"order_by": "ModifierOption.id"},
    )


class ModifierOption(SQLModel, table=True):
    __tablename__ = "modifier_options"

    id: int | None = Field(default=None, primary_key=True)
    menu_item_id: int = Field(foreign_key="menu_items.id", index=True)
    name: str
    price_cents: int = 0

    menu_item: MenuItem | None = Relationship(back_populates="modifiers")


class OrderItemModifier(SQLModel, table=True):
    __tablename__ = "order_item_modifiers"

    order_item_id: int = Field(foreign_key="order_items.id", primary_key=True)
    modifier_option_id: int = Field(foreign_key="modifier_options.id", primary_key=True)


class Order(SQLModel, table=True):
    __tablename__ = "orders"

    # A UUID string generated on the server's phone, so retries reuse the same id.
    id: str = Field(primary_key=True)
    table_id: int = Field(foreign_key="dining_tables.id", index=True)
    server_name: str
    status: OrderStatus = Field(default=OrderStatus.new, index=True)
    # Always set by the server, never taken from the request.
    created_at: datetime = Field(default_factory=utcnow, index=True)  # when the order reached the server
    updated_at: datetime = Field(default_factory=utcnow)
    # When the server tapped Send. Same as created_at, except for an order that was
    # queued offline: the server backdates it by how long the phone says it waited.
    placed_at: datetime = Field(default_factory=utcnow, index=True)

    table: DiningTable | None = Relationship()
    items: list["OrderItem"] = Relationship(
        back_populates="order",
        sa_relationship_kwargs={"order_by": "OrderItem.id"},
    )


class OrderItem(SQLModel, table=True):
    __tablename__ = "order_items"

    id: int | None = Field(default=None, primary_key=True)
    order_id: str = Field(foreign_key="orders.id", index=True)
    menu_item_id: int = Field(foreign_key="menu_items.id")
    quantity: int
    special_instructions: str | None = None
    # Which guest at the table it's for (1, 2, ...). None means shared (e.g. an
    # appetizer), and is also what orders from before seats existed have.
    seat: int | None = None

    order: Order | None = Relationship(back_populates="items")
    menu_item: MenuItem | None = Relationship()
    modifiers: list[ModifierOption] = Relationship(
        link_model=OrderItemModifier,
        sa_relationship_kwargs={"order_by": "ModifierOption.id"},
    )


class OrderEvent(SQLModel, table=True):
    __tablename__ = "order_events"

    id: int | None = Field(default=None, primary_key=True)
    order_id: str = Field(foreign_key="orders.id", index=True)
    from_status: OrderStatus
    to_status: OrderStatus
    at: datetime = Field(default_factory=utcnow)
