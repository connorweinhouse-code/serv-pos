import os
from pathlib import Path

from sqlalchemy import event, inspect, text
from sqlmodel import Session, SQLModel, create_engine

# Local default: a SQLite file next to the backend folder. Production sets DATABASE_URL.
DEFAULT_SQLITE_PATH = Path(__file__).resolve().parent.parent / "serv_pos.db"


def _database_url() -> str:
    url = os.environ.get("DATABASE_URL") or f"sqlite:///{DEFAULT_SQLITE_PATH}"
    # Render hands out postgres:// or postgresql:// URLs; tell SQLAlchemy to use the psycopg (v3) driver.
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


DATABASE_URL = _database_url()
_is_sqlite = DATABASE_URL.startswith("sqlite")

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if _is_sqlite else {},
    pool_pre_ping=not _is_sqlite,  # replace connections the database closed while idle
)

if _is_sqlite:
    # SQLite ignores foreign keys unless you turn them on for every connection.
    @event.listens_for(engine, "connect")
    def _enable_sqlite_foreign_keys(dbapi_connection, _record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


def init_db() -> None:
    # Importing models registers the tables on SQLModel.metadata.
    from app import models  # noqa: F401

    new_servers_table = not inspect(engine).has_table("servers")
    SQLModel.metadata.create_all(engine)
    _upgrade_existing_tables()
    if new_servers_table:
        # Only when the table is first made, so a manager who removes everyone
        # doesn't get the starting names back on the next restart.
        from app.seed import SERVER_NAMES

        with Session(engine) as session:
            session.add_all(models.Server(name=name) for name in SERVER_NAMES)
            session.commit()


def _upgrade_existing_tables() -> None:
    # create_all makes missing tables but never changes existing ones, so columns
    # added later are added here for databases created before them.
    columns = {c["name"] for c in inspect(engine).get_columns("orders")}
    if "placed_at" not in columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE orders ADD COLUMN placed_at TIMESTAMP"))
            conn.execute(text("UPDATE orders SET placed_at = created_at"))
            conn.execute(text("CREATE INDEX ix_orders_placed_at ON orders (placed_at)"))
    item_columns = {c["name"] for c in inspect(engine).get_columns("order_items")}
    if "seat" not in item_columns:
        with engine.begin() as conn:
            # Existing items get NULL, which every screen shows as "no seat".
            conn.execute(text("ALTER TABLE order_items ADD COLUMN seat INTEGER"))
    table_columns = {c["name"] for c in inspect(engine).get_columns("dining_tables")}
    if "removed" not in table_columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE dining_tables ADD COLUMN removed BOOLEAN NOT NULL DEFAULT FALSE"))
    _upgrade_menu_tables()


def _columns(conn, table: str) -> set[str]:
    return {c["name"] for c in inspect(conn).get_columns(table)}


def _upgrade_menu_tables() -> None:
    """Menu editing (manager view): categories become their own table, menu rows
    can be archived, and order items remember the prices they were sold at."""
    with engine.begin() as conn:
        menu_columns = _columns(conn, "menu_items")
        if "description" not in menu_columns:
            conn.execute(text("ALTER TABLE menu_items ADD COLUMN description TEXT"))
        if "archived" not in menu_columns:
            conn.execute(text("ALTER TABLE menu_items ADD COLUMN archived BOOLEAN NOT NULL DEFAULT FALSE"))
        if "category_id" not in menu_columns:
            conn.execute(text("ALTER TABLE menu_items ADD COLUMN category_id INTEGER REFERENCES categories(id)"))
            conn.execute(text("CREATE INDEX ix_menu_items_category_id ON menu_items (category_id)"))

        if "category" in menu_columns:
            # The old text column: make one category per distinct name, in the order
            # the menu showed them (by their first item), point items at it, then drop it.
            rows = conn.execute(
                text("SELECT category, MIN(id) AS first_id FROM menu_items GROUP BY category ORDER BY first_id")
            ).all()
            for position, (name, _first_id) in enumerate(rows):
                conn.execute(
                    text("INSERT INTO categories (name, position, archived) VALUES (:name, :position, :archived)"),
                    {"name": name, "position": position, "archived": False},
                )
                category_id = conn.execute(
                    text("SELECT MAX(id) FROM categories WHERE name = :name"), {"name": name}
                ).scalar_one()
                conn.execute(
                    text("UPDATE menu_items SET category_id = :id WHERE category = :name"),
                    {"id": category_id, "name": name},
                )
            conn.execute(text("DROP INDEX IF EXISTS ix_menu_items_category"))
            conn.execute(text("ALTER TABLE menu_items DROP COLUMN category"))

        if "archived" not in _columns(conn, "modifier_options"):
            conn.execute(text("ALTER TABLE modifier_options ADD COLUMN archived BOOLEAN NOT NULL DEFAULT FALSE"))

        # Prices at the time of ordering. Prices couldn't be edited before this
        # change, so today's menu prices are exactly what past orders were sold at.
        if "unit_price_cents" not in _columns(conn, "order_items"):
            conn.execute(text("ALTER TABLE order_items ADD COLUMN unit_price_cents INTEGER"))
            conn.execute(
                text(
                    "UPDATE order_items SET unit_price_cents = "
                    "(SELECT price_cents FROM menu_items WHERE menu_items.id = order_items.menu_item_id)"
                )
            )
        if "price_cents" not in _columns(conn, "order_item_modifiers"):
            conn.execute(text("ALTER TABLE order_item_modifiers ADD COLUMN price_cents INTEGER"))
            conn.execute(
                text(
                    "UPDATE order_item_modifiers SET price_cents = (SELECT price_cents FROM modifier_options "
                    "WHERE modifier_options.id = order_item_modifiers.modifier_option_id)"
                )
            )


def get_session():
    with Session(engine) as session:
        yield session
