import os
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

from alembic import command
from alembic.util import CommandError
from fastapi.testclient import TestClient
from sqlalchemy import String, func, inspect, select
from sqlalchemy.engine import URL, make_url
from sqlalchemy.orm import Session
from sqlalchemy.schema import CreateSchema, DropSchema

from app import main
from app.database import Base, get_db, make_engine, migration_config, verify_database_revision
from app.models import Decision, Idea, Milestone, Project, ResearchItem, Task

EMPTY_COUNTS = {"projects": 0, "tasks": 0, "ideas": 0}


class FoundationTest(unittest.TestCase):
    def sqlite_engine(self):
        directory = self.enterContext(tempfile.TemporaryDirectory())
        url = URL.create("sqlite", database=str(Path(directory) / "test.db"))
        engine = make_engine(url)
        self.addCleanup(engine.dispose)
        return engine

    def migration_config_for(self, engine):
        config = migration_config()
        config.attributes["database_url"] = engine.url
        return config

    def test_sqlite_lifecycle(self):
        engine = self.sqlite_engine()
        with self.assertRaisesRegex(RuntimeError, "has not been initialized"):
            verify_database_revision(engine)
        self.assertFalse(Path(engine.url.database).exists())
        self.exercise_database(engine)

    def test_postgresql_lifecycle(self):
        url = os.environ.get("PROJECT_HQ_TEST_POSTGRES_URL")
        if not url:
            self.skipTest("Set PROJECT_HQ_TEST_POSTGRES_URL to run PostgreSQL tests.")

        url = make_url(url)
        self.assertEqual(url.drivername, "postgresql+psycopg")
        server_engine = make_engine(url)
        self.addCleanup(server_engine.dispose)

        schema = "project_hq_test_" + uuid4().hex
        with server_engine.begin() as connection:
            connection.execute(CreateSchema(schema))

        def drop_test_schema():
            with server_engine.begin() as connection:
                connection.execute(DropSchema(schema, cascade=True))

        self.addCleanup(drop_test_schema)
        test_engine = make_engine(url.set(query={**url.query, "options": f"-csearch_path={schema}"}))
        self.addCleanup(test_engine.dispose)
        self.exercise_database(test_engine)

    def exercise_database(self, engine):
        config = self.migration_config_for(engine)

        def test_db():
            with Session(engine, autoflush=False) as session:
                yield session

        with (
            patch.object(main, "engine", engine),
            patch.dict(main.app.dependency_overrides, {get_db: test_db}),
            patch.dict(os.environ, {"NOTION_TOKEN": ""}),
        ):
            with self.assertRaisesRegex(RuntimeError, "before starting the API"):
                with TestClient(main.app):
                    self.fail("An unmigrated database must stop API startup.")
            if engine.url.get_backend_name() == "postgresql":
                self.assertEqual(inspect(engine).get_table_names(), [])

            command.upgrade(config, "head")
            command.check(config)
            with engine.connect() as connection:
                for table in Base.metadata.sorted_tables:
                    self.assertEqual(connection.scalar(select(func.count()).select_from(table)), 0)

            with TestClient(main.app) as client:
                self.assertEqual(client.get("/api/health").json()["counts"], EMPTY_COUNTS)
                self.assertEqual(client.get("/api/overview").json()["projects_total"], 0)
                result = client.post("/api/projects", json={"name": "Test project"})
                self.assertEqual(result.status_code, 200, result.text)
                project = result.json()
                path = "/api/projects/" + project["id"]
                self.assert_write_validation(client, Project, path, {"name": "Test project"})
                self.assertEqual(client.patch(path, json={}).json(), project)
                self.assertEqual(client.patch(path, json={"progress": 25}).json()["progress"], 25)
                self.assertEqual(client.get(path + "/workspace").status_code, 200)

                records = []
                for model in (Task, Idea, ResearchItem, Decision, Milestone):
                    kind = model.__tablename__
                    payload = {"title": "Test record", "project_id": project["id"]}
                    result = client.post(
                        "/api/" + kind, json=payload
                    )
                    self.assertEqual(result.status_code, 200, result.text)
                    record_path = "/api/" + kind + "/" + result.json()["id"]
                    records.append(record_path)
                    self.assert_write_validation(client, model, record_path, payload)
                    edited = client.patch(record_path, json={"title": "Updated record"})
                    self.assertEqual(edited.status_code, 200, edited.text)
                    self.assertEqual(
                        client.patch(record_path, json={"project_id": "missing"}).status_code, 422
                    )
                    if model is not Task:
                        cleared = client.patch(record_path, json={"project_id": ""})
                        self.assertEqual(cleared.json()["project_id"], "")
                        self.assertEqual(
                            client.patch(record_path, json={"project_id": project["id"]}).status_code,
                            200,
                        )
                self.assertEqual(client.delete(path).status_code, 409)
                self.assertEqual(
                    len(client.get("/api/search", params={"q": "UPDATED RECORD"}).json()["items"]), 5
                )
                self.assertEqual(client.get("/api/integrations/notion/status").status_code, 200)
                self.assertTrue(client.get("/api/activity").json()["items"])

            command.upgrade(config, "head")
            with TestClient(main.app) as client:
                self.assertEqual(client.get(path).json()["progress"], 25)
                for record_path in records:
                    self.assertEqual(client.delete(record_path).status_code, 200)
                self.assertEqual(client.delete(path).status_code, 200)

            with TestClient(main.app) as client:
                self.assertEqual(client.get("/api/health").json()["counts"], EMPTY_COUNTS)

        command.downgrade(config, "base")
        self.assertFalse(set(inspect(engine).get_table_names()) & set(Base.metadata.tables))
        command.upgrade(config, "head")
        verify_database_revision(engine)

    def assert_write_validation(self, client, model, record_path, create_payload):
        collection_path = f"/api/{model.__tablename__}"
        original_rows = client.get(collection_path).json()["items"]
        for column in model.__table__.columns:
            if column.name in {"id", "created_at", "updated_at", "workspace_id"}:
                continue
            invalid_values = []
            if not column.nullable:
                invalid_values.append(None)
            if isinstance(column.type, String) and column.type.length is not None:
                invalid_values.append("x" * (column.type.length + 1))

            for value in invalid_values:
                with self.subTest(table=model.__tablename__, field=column.name, value=value):
                    invalid_field = {column.name: value}
                    attempts = (
                        client.post(collection_path, json={**create_payload, **invalid_field}),
                        client.patch(record_path, json=invalid_field),
                    )
                    for response in attempts:
                        self.assertEqual(response.status_code, 422, response.text)
                        self.assertEqual(response.json()["detail"][0]["loc"], ["body", column.name])

        self.assertEqual(client.get(collection_path).json()["items"], original_rows)
        if model is ResearchItem:
            updated = client.patch(record_path, json={"tags": "x" * 500, "summary": "x" * 1000})
            self.assertEqual(updated.status_code, 200, updated.text)
            self.assertEqual(len(updated.json()["tags"]), 500)
            self.assertEqual(len(updated.json()["summary"]), 1000)

    def test_legacy_sqlite_adoption_preserves_existing_records(self):
        engine = self.sqlite_engine()
        config = self.migration_config_for(engine)
        command.upgrade(config, "0001")
        baseline = inspect(engine).get_columns("projects")
        with engine.begin() as connection:
            connection.exec_driver_sql("DROP TABLE alembic_version")
            values = {column["name"]: "" for column in baseline}
            values.update(id="existing-id", name="Existing project", progress=0,
                          created_at="2026-01-01", updated_at="2026-01-01")
            columns = ", ".join(values)
            placeholders = ", ".join("?" for _ in values)
            connection.exec_driver_sql(
                f"INSERT INTO projects ({columns}) VALUES ({placeholders})", tuple(values.values())
            )
        with self.assertRaisesRegex(CommandError, "already contains tables"):
            command.upgrade(config, "head")
        self.assertFalse(inspect(engine).has_table("alembic_version"))

        config.cmd_opts = SimpleNamespace(x=["validate_legacy_sqlite=1"])
        with self.assertRaisesRegex(CommandError, "requires an unversioned SQLite file and revision 0001"):
            command.stamp(config, "head")
        self.assertFalse(inspect(engine).has_table("alembic_version"))
        command.stamp(config, "0001")
        config.cmd_opts = None
        command.upgrade(config, "head")
        verify_database_revision(engine)
        with Session(engine) as session:
            project = session.get(Project, "existing-id")
            self.assertEqual(project.name, "Existing project")
            self.assertIsNone(project.workspace_id)

    def test_legacy_sqlite_adoption_rejects_mismatched_schema(self):
        engine = self.sqlite_engine()
        with engine.begin() as connection:
            connection.exec_driver_sql("CREATE TABLE projects (id VARCHAR(36) PRIMARY KEY)")
            connection.exec_driver_sql("INSERT INTO projects VALUES ('existing-id')")

        config = self.migration_config_for(engine)
        config.cmd_opts = SimpleNamespace(x=["validate_legacy_sqlite=1"])
        with self.assertRaisesRegex(CommandError, "differs from the v0.4.1 baseline"):
            command.stamp(config, "0001")
        self.assertEqual(inspect(engine).get_table_names(), ["projects"])
        with engine.connect() as connection:
            self.assertEqual(connection.exec_driver_sql("SELECT id FROM projects").scalar(), "existing-id")


if __name__ == "__main__":
    unittest.main()
