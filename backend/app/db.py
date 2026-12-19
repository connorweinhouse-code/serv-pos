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


def get_session():
    with Session(engine) as session:
        yield session
