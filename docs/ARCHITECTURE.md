# Project HQ architecture

## Current implementation

Next.js renders the UI and sends HTTP requests to FastAPI. FastAPI validates the request, opens a SQLAlchemy session for it, and returns records as JSON. SQLAlchemy maps Python objects to rows and sends SQL to SQLite or to PostgreSQL through Psycopg. Both databases use the same application models.

The frontend uses a single Next.js route. Workspace, project, view and tab live in URL query parameters. The frontend sends its signed-in session cookie and selected workspace ID to FastAPI. See the [frontend inventory](UI_REDESIGN_INVENTORY.md) for screens and reusable components.

Projects own work and knowledge through tasks, milestones, ideas, research, and decisions. Tasks can carry personal assignments, one level of subtasks, and checklists. Project intelligence derives progress, health, and calendar/timeline entries from saved records. Activity events connect new changes to projects. Knowledge extensions add personal bookmarks, workspace-scoped links, and stored attachments. Exports use the same workspace scope and omit credentials, sessions, history, and personal bookmarks.

## Database setup and runtime

- Both Alembic and FastAPI read `DATABASE_URL` from the process environment or the root `.env`. SQLite is the default.
- Alembic revision `0001` records the eight existing application tables, their indexes, and the task-to-project foreign key. It creates an empty schema and records the applied revision in `alembic_version`.
- On startup, FastAPI reads the database revision and compares it with the migration files bundled with the release. A new or outdated database needs an explicit setup command before the API will accept requests.
- The existing SQLite adoption workflow compares the schema before writing the version marker. Local PostgreSQL and Compose PostgreSQL each use separate storage from SQLite.
- Schema head `0013` includes sessions and roles, AI configuration and conversations, proposal and import state, task productivity, project activity, knowledge extensions, private project drafts, and opt-in demo markers. Compose stores PostgreSQL data in a named volume. Stopping services preserves it.

## Identity and sessions

In the local identity sandbox, Keycloak handles credentials and sends email to Mailpit. FastAPI verifies the OpenID Connect callback and uses migration `0002` to persist hashed session identifiers. Migration `0003` links new sessions to stable Project HQ accounts identified by Keycloak issuer and subject. See the [identity sandbox](IDENTITY.md) for ports, setup, and account flows.

## Workspace authorization

On each data request, FastAPI checks the account and its membership. SQLAlchemy scopes relationships, counts, activity, search, exports and AI context to the verified workspace. Owner, editor and viewer permissions control writes, and browser-origin checks apply to state-changing requests. Account-private data also filters by author or owner where applicable, including conversations, plan drafts, bookmarks and demos. Owners manage membership and provider configuration. A demo workspace is created explicitly and stays private to its account. Legacy single-user mode reads rows without a workspace, and Notion sync runs in that mode. [Workspace authorization](WORKSPACES.md)

## AI and approval

Copilot builds a bounded prompt from authorized records and calls a provider interface. Managed mode resolves an operator-controlled model catalog and backend secrets. BYOK resolves encrypted workspace credentials. Ollama runs local inference on the internal Compose network. External sends require confirmation. The current managed usage counters are scoped to one API process. The workspace policy and provider choices control availability.

Chat history belongs to an account and a project within a workspace. Presets and daily briefings return calculated facts separately from generated advice. The approval endpoints validate selected or edited proposals and use the ordinary record-writing services. Confirmation receipts prevent repeat creation. A natural-language project description goes to the selected provider with planning instructions. A template uses the same private draft review with no model call. Project confirmation writes the project and selected records together.

## Notion integration

FastAPI calls the Notion REST API (`Notion-Version: 2026-03-11`) and stores a mapping for each configured entity type in the application database. The browser only calls FastAPI.

## Notion sync policy

- Notion pages and local records are linked through `NotionSyncMap` and a `Project HQ ID` property.
- Local edits to mapped records are pushed when the local update timestamp is newer than the last sync and the Notion page has not changed since that sync.
- Notion edits are pulled when the page timestamp is newer than the last sync.
- If both sides changed, the conflict is reported and Notion values win for that sync.
- Sync is manual; it does not delete Notion pages or run in the background.

## Local operating limits

The identity sandbox uses loopback HTTP, Keycloak's development profile, and Mailpit. Production HTTPS and identity configuration, external email delivery, distributed usage limits, backup and restore operations, and public launch remain separate from the local portfolio milestone. [Roadmap](ROADMAP.md)
