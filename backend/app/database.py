import os
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./project_hq.db")
connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args, future=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

class Base(DeclarativeBase):
    pass

def migrate_schema():
    # Safe additive migrations for users upgrading from v0.2 SQLite databases.
    if DATABASE_URL.startswith("sqlite"):
        from sqlalchemy import inspect, text
        inspector = inspect(engine)
        with engine.begin() as conn:
            if "projects" in inspector.get_table_names():
                cols = {c["name"] for c in inspector.get_columns("projects")}
                if "documents_url" not in cols:
                    conn.execute(text("ALTER TABLE projects ADD COLUMN documents_url TEXT DEFAULT ''"))
            if "tasks" in inspector.get_table_names():
                cols = {c["name"] for c in inspector.get_columns("tasks")}
                if "depends_on" not in cols:
                    conn.execute(text("ALTER TABLE tasks ADD COLUMN depends_on TEXT DEFAULT ''"))
                if "document_url" not in cols:
                    conn.execute(text("ALTER TABLE tasks ADD COLUMN document_url TEXT DEFAULT ''"))
                if "updated_at" not in cols:
                    conn.execute(text("ALTER TABLE tasks ADD COLUMN updated_at DATETIME"))
                    conn.execute(text("UPDATE tasks SET updated_at = created_at WHERE updated_at IS NULL"))
            for table in ("ideas", "research", "decisions", "milestones"):
                if table in inspector.get_table_names():
                    cols = {c["name"] for c in inspector.get_columns(table)}
                    if table == "milestones" and "created_at" not in cols:
                        conn.execute(text("ALTER TABLE milestones ADD COLUMN created_at DATETIME"))
                        conn.execute(text("UPDATE milestones SET created_at = CURRENT_TIMESTAMP WHERE created_at IS NULL"))
                        cols.add("created_at")
                    if "updated_at" not in cols:
                        conn.execute(text(f"ALTER TABLE {table} ADD COLUMN updated_at DATETIME"))
                        if "created_at" in cols:
                            conn.execute(text(f"UPDATE {table} SET updated_at = created_at WHERE updated_at IS NULL"))

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
