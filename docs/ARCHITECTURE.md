# Architecture — Project HQ v0.5.0

## Current implementation

Next.js renders the UI and sends HTTP requests to FastAPI. FastAPI validates the request, opens a SQLAlchemy session for it, and returns records as JSON. SQLAlchemy maps Python objects to rows and sends SQL to SQLite or to PostgreSQL through Psycopg. Both databases use the same application models.

Core domains: Projects, Tasks, Ideas, Research, Decisions, Milestones, Activity, and Notion sync mappings.

## Database setup and runtime

- Both Alembic and FastAPI read `DATABASE_URL` from the process environment or the root `.env`. SQLite is the default.
- Alembic revision `0001` records the eight existing application tables, their indexes, and the task-to-project foreign key. It creates an empty schema and records the applied revision in `alembic_version`.
- On startup, FastAPI reads the database revision and compares it with the migration files bundled with the release. A new or outdated database needs an explicit setup command before the API will accept requests.
- The existing SQLite adoption workflow compares the schema before writing the version marker. Local PostgreSQL and Compose PostgreSQL each use separate storage from SQLite.

## Identity and sessions

In the local identity sandbox, Keycloak handles credentials and sends email to Mailpit. FastAPI verifies the OpenID Connect callback and uses migration `0002` to persist hashed session identifiers. Migration `0003` links new sessions to stable Project HQ accounts identified by Keycloak issuer and subject. See the [identity sandbox](IDENTITY.md) for ports, setup, and account flows.

## Workspace authorization

On each data request, FastAPI checks the signed-in account and its membership in the selected workspace. SQLAlchemy queries and writes use that authorized workspace ID. This includes relationships, aggregate counts, activity, search, and the local AI helper. Legacy single-user mode uses only rows without a workspace. Notion remains a legacy-mode integration until its configuration and credentials are scoped to workspaces. See the [workspace guide](WORKSPACES.md) for roles and migration details.

## Notion integration

FastAPI calls the Notion REST API (`Notion-Version: 2026-03-11`) and stores a mapping for each configured entity type in the application database. The browser only calls FastAPI.

## Notion sync policy

- Notion pages and local records are linked through `NotionSyncMap` and a `Project HQ ID` property.
- Local edits to mapped records are pushed when the local update timestamp is newer than the last sync and the Notion page has not changed since that sync.
- Notion edits are pulled when the page timestamp is newer than the last sync.
- If both sides changed, the conflict is reported and Notion values win for that sync.
- Sync is manual; it does not delete Notion pages or run in the background.

## Production target

Next.js → FastAPI → domain services → repository interfaces → PostgreSQL, with Notion as an external integration. Add authentication, workspace RBAC, background workers, vector retrieval, object storage, formal tests, backups, and observability before public launch.
