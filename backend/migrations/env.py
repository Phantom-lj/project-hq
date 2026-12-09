from logging.config import fileConfig

from alembic import context
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from alembic.operations import Operations
from alembic.util import CommandError
from sqlalchemy import MetaData, create_engine, inspect

from app import models  # Registers the tables on Base.metadata.
from app.database import Base, database_url, make_engine

config = context.config
if config.config_file_name:
    fileConfig(config.config_file_name, disable_existing_loggers=False)

target_metadata = Base.metadata
validate_legacy_sqlite = context.get_x_argument(as_dictionary=True).get(
    "validate_legacy_sqlite"
) == "1"
url = config.attributes.get("database_url") or database_url()


def validate_baseline(connection):
    migration = context.get_context()
    inspector = inspect(connection)
    if (
        connection.dialect.name != "sqlite"
        or inspector.has_table("alembic_version")
        or context.get_revision_argument() != "0001"
    ):
        raise CommandError("Legacy adoption requires an unversioned SQLite file and revision 0001.")

    # Compare against the original revision even as application models evolve.
    scratch_engine = create_engine("sqlite://")
    try:
        with scratch_engine.begin() as scratch:
            with Operations.context(MigrationContext.configure(scratch)):
                context.script.get_revision("0001").module.upgrade()
            baseline = MetaData()
            baseline.reflect(scratch)
    finally:
        scratch_engine.dispose()
    if compare_metadata(migration, baseline) or any(
        inspector.get_pk_constraint(table.name)["constrained_columns"]
        != list(table.primary_key.columns.keys())
        for table in baseline.sorted_tables
    ):
        raise CommandError(
            "The SQLite schema differs from the v0.4.1 baseline. "
            "Use the existing database with v0.4.1 or review its schema on a backup copy."
        )


if context.is_offline_mode():
    if validate_legacy_sqlite:
        raise CommandError("Legacy adoption requires an online connection.")
    context.configure(url=url, target_metadata=target_metadata, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()
else:
    engine = make_engine(url)
    try:
        with engine.begin() as connection:
            if connection.dialect.name == "sqlite":
                # Include SQLite DDL in the transaction on Python's legacy sqlite3 driver.
                connection.exec_driver_sql("BEGIN")
            context.configure(
                connection=connection,
                target_metadata=target_metadata,
                compare_server_default=True,
            )
            if validate_legacy_sqlite:
                validate_baseline(connection)
            context.run_migrations()
    finally:
        engine.dispose()
