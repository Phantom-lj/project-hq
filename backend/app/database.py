import os
from pathlib import Path

from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.script import ScriptDirectory
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.engine import Engine, URL, make_url
from sqlalchemy.orm import DeclarativeBase, sessionmaker

BACKEND_DIR = Path(__file__).resolve().parents[1]
load_dotenv(BACKEND_DIR.parent / ".env")


def database_url() -> URL:
    default_url = URL.create("sqlite", database=str(BACKEND_DIR / "project_hq.db"))
    url = make_url(os.getenv("DATABASE_URL") or default_url)
    if url.drivername == "postgresql":
        url = url.set(drivername="postgresql+psycopg")
    return url


def make_engine(url: URL) -> Engine:
    if url.get_backend_name() == "sqlite":
        return create_engine(url, connect_args={"check_same_thread": False})
    return create_engine(url, pool_pre_ping=True)


def migration_config() -> Config:
    return Config(str(BACKEND_DIR / "alembic.ini"))


def verify_database_revision(engine: Engine) -> None:
    instructions = "Run the database setup steps in README.md before starting the API."
    url = engine.url
    if (url.get_backend_name() == "sqlite" and url.database not in (None, "", ":memory:")
            and url.query.get("uri") != "true" and not Path(url.database).is_file()):
        raise RuntimeError(f"The SQLite database file has not been initialized. {instructions}")

    expected = set(ScriptDirectory.from_config(migration_config()).get_heads())
    with engine.connect() as connection:
        actual = set(MigrationContext.configure(connection).get_current_heads())
    if actual != expected:
        raise RuntimeError(f"The database revision does not match this release. {instructions}")


engine = make_engine(database_url())
SessionLocal = sessionmaker(bind=engine, autoflush=False)


class Base(DeclarativeBase):
    pass


def get_db():
    with SessionLocal() as db:
        yield db
