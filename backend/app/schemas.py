"""Shapes of the JSON the API accepts and returns (separate from the database tables)."""

from datetime import datetime, timezone
from typing import Annotated, Literal
from uuid import UUID

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints

from app.models import OrderStatus


def _as_utc(value: datetime) -> datetime:
    # SQLite drops the timezone; every time we store is UTC, so say so in the JSON.
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


UtcDatetime = Annotated[datetime, AfterValidator(_as_utc)]
NonEmptyStr = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


# ---- Requests ----

ShortName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30)]
SeatCount = Annotated[int, Field(ge=1, le=30)]


class ServerWrite(BaseModel):
    name: ShortName


class TableCreate(BaseModel):
    label: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=10)]
    seats: SeatCount


class TableUpdate(BaseModel):
    label: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=10)] | None = None
    seats: SeatCount | None = None

class OrderItemCreate(BaseModel):
    menu_item_id: int
    quantity: int = Field(ge=1)
    special_instructions: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] | None = None
    modifier_option_ids: list[int] = []
    seat: int | None = Field(default=None, ge=1)  # None = shared


class OrderCreate(BaseModel):
    # No times or status here: the server sets those.
    id: UUID
    table_id: int
    server_name: NonEmptyStr
    items: list[OrderItemCreate] = Field(min_length=1)
    # How long ago (by the phone's own stopwatch) the server tapped Send, for an
    # order that waited offline. A duration, not a clock time, so a phone with
    # the wrong time set can't skew it. The server caps it (see MAX_PLACED_AGE_MS in main.py).
    placed_ms_ago: int = Field(default=0, ge=0)


class StatusUpdate(BaseModel):
    status: OrderStatus


# Menu editing (manager). Names and prices are checked in main.py, which gives
# plain-language errors ("Item name is required") instead of pydantic's wording.
# Every field of an *Update is optional: only the fields sent are changed.


class CategoryCreate(BaseModel):
    name: str


class CategoryUpdate(BaseModel):
    name: str | None = None
    archived: bool | None = None


class CategoryMove(BaseModel):
    direction: Literal["up", "down"]


class MenuItemCreate(BaseModel):
    category_id: int
    name: str
    price_cents: int
    description: str | None = None


class MenuItemUpdate(BaseModel):
    # The kitchen's "86" switch: false = sold out, true = back.
    available: bool | None = None
    # The manager's edits.
    name: str | None = None
    category_id: int | None = None
    price_cents: int | None = None
    description: str | None = None
    archived: bool | None = None


class ModifierCreate(BaseModel):
    name: str
    price_cents: int = 0


class ModifierUpdate(BaseModel):
    name: str | None = None
    price_cents: int | None = None
    archived: bool | None = None


# ---- Responses ----

class ServerRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


class TableRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    label: str
    seats: int


class ModifierRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    price_cents: int
    archived: bool = False


class MenuItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    category_id: int
    price_cents: int
    description: str | None
    available: bool
    archived: bool
    modifiers: list[ModifierRead]


class MenuCategory(BaseModel):
    id: int
    category: str  # the category's name (kept as "category" so older app versions still read it)
    archived: bool
    items: list[MenuItemRead]


class OrderModifierRead(BaseModel):
    id: int
    name: str
    price_cents: int  # what it cost when the order was placed


class OrderItemRead(BaseModel):
    id: int
    menu_item_id: int
    name: str
    quantity: int
    special_instructions: str | None
    seat: int | None
    unit_price_cents: int  # the item's price when the order was placed
    modifiers: list[OrderModifierRead]


class OrderRead(BaseModel):
    id: str
    table_id: int
    table_label: str
    server_name: str
    status: OrderStatus
    created_at: UtcDatetime
    updated_at: UtcDatetime
    placed_at: UtcDatetime
    items: list[OrderItemRead]
