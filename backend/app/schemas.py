"""Shapes of the JSON the API accepts and returns (separate from the database tables)."""

from datetime import datetime, timezone
from typing import Annotated
from uuid import UUID

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints

from app.models import OrderStatus


def _as_utc(value: datetime) -> datetime:
    # SQLite drops the timezone; every time we store is UTC, so say so in the JSON.
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


UtcDatetime = Annotated[datetime, AfterValidator(_as_utc)]
NonEmptyStr = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


# ---- Requests ----

class OrderItemCreate(BaseModel):
    menu_item_id: int
    quantity: int = Field(ge=1)
    special_instructions: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] | None = None
    modifier_option_ids: list[int] = []


class OrderCreate(BaseModel):
    # No created_at, updated_at or status here: the server sets those.
    id: UUID
    table_id: int
    server_name: NonEmptyStr
    items: list[OrderItemCreate] = Field(min_length=1)


class StatusUpdate(BaseModel):
    status: OrderStatus


# ---- Responses ----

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


class MenuItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    price_cents: int
    available: bool
    modifiers: list[ModifierRead]


class MenuCategory(BaseModel):
    category: str
    items: list[MenuItemRead]


class OrderItemRead(BaseModel):
    id: int
    menu_item_id: int
    name: str
    quantity: int
    special_instructions: str | None
    modifiers: list[ModifierRead]


class OrderRead(BaseModel):
    id: str
    table_id: int
    table_label: str
    server_name: str
    status: OrderStatus
    created_at: UtcDatetime
    updated_at: UtcDatetime
    items: list[OrderItemRead]
