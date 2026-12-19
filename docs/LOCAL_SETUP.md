# Project HQ

Project HQ is a local project and knowledge management application built as a software engineering portfolio project. The signed-in workspace brings project planning, personal tasks, knowledge libraries, and optional AI into one application.

Fresh installations begin with zero project records. The demo is a separate private workspace that an account chooses to create. For the full experience, start the Keycloak and PostgreSQL sandbox. The PowerShell and default SQLite Compose instructions below run the single-user mode. [Signed-in setup](IDENTITY.md)

- **Plan and deliver projects.** Create a project manually, from a template, or from an AI plan you can edit and approve. Track team and personal tasks, subtasks, checklists, milestones, schedules, and progress reports.
- **Keep project knowledge together.** Organize Ideas, Research, and Decisions, attach supported files, use workspace search or Quick actions, and export records.
- **Use AI with review.** Choose managed OpenAI or Gemini, a workspace-supplied key, or local Ollama. Copilot uses authorized project context. Approve proposed changes before they become project records.

[Architecture](ARCHITECTURE.md) · [Acceptance and known limits](FINAL_ACCEPTANCE.md) · [Build status](BUILD_STATUS.md) · [Roadmap](ROADMAP.md)

[Redesigned app walkthrough and portfolio screenshots](PORTFOLIO_DEPLOYMENT.md)

## Earlier v0.4 release notes

### UI / UX
- Warm off-white and sage-green palette designed for long work sessions.
- Clear navigation, softer contrast, spacious cards, responsive layouts, and simpler visual hierarchy.
- Project detail workspace with Overview, Tasks, Research, Decisions, and Milestones tabs.
- Filterable project portfolio and task Kanban board.

### Project workspaces
- Project overview with progress, next action, open task count, research count, milestone count, and project document link.
- Project-specific task, research, decision, and milestone views.
- Task statuses: Backlog, Todo, In Progress, Blocked, Review, Done.
- Search and status/priority filters on the global task board.
- Task due dates, priority, assignee, dependency IDs, and document URLs.
- Project document links for a Drive folder, project brief, or Notion page.
- API route for a project workspace and filtered task queries.

### Real Notion REST sync
- Backend-only Notion API token handling.
- Manual sync for Projects, Tasks, Ideas, Research, Decisions, and Milestones.
- Stable local-to-Notion page mapping via `Project HQ ID`.
- Pull existing mapped Notion pages into Project HQ's database and push unmapped local records into configured Notion databases.
- Timestamp-based two-way sync for mapped fields; conflicts are reported and Notion wins; manual sync only.
- Settings screen reports connection state and lets you sync configured databases.
- See [`NOTION_SETUP.md`](../NOTION_SETUP.md) for database property requirements and exact setup steps.

### Still intentionally not included
- Email invitations, ownership transfer, and workspace-specific Notion sync.
- Background sync, Notion webhooks, and automated conflict resolution (timestamp-based conflicts are reported; Notion wins).
- Full LLM/RAG project agent.
- Production deployment hardening.

## Stack

- Frontend: Next.js 16, React 19, TypeScript
- Backend: FastAPI, SQLAlchemy
- Database: SQLite by default or PostgreSQL via Psycopg. Alembic manages schema revisions.
- External source: Notion API (optional)
- Containerization: Docker Compose

## Requirements

- Node.js 20.9+
- Python 3.11+
- npm
- Docker optional

## Run single-user mode locally (Windows PowerShell)

### 1. Configure environment

From the repository root:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

You can leave Notion variables blank while testing the local app. To use Notion, follow `NOTION_SETUP.md` and set the token/data-source IDs in `.env`.

### 2. Prepare the backend and database

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Choose a setup path while still in `backend`.

- **Fresh SQLite.** Keep the default `DATABASE_URL` and run `python -m alembic upgrade head`.
- **Existing SQLite.** Use [Adopt an existing SQLite database](#adopt-an-existing-sqlite-database) before starting v0.5.0.
- **Fresh PostgreSQL.** Create an empty database called `project_hq` and give a local login ownership of that database. Set `DATABASE_URL=postgresql+psycopg://project_hq:YOUR_PASSWORD@127.0.0.1:5432/project_hq` in the root `.env`, substituting your credentials and port. URL-encode special characters in credentials. Run `python -m alembic upgrade head`. The SQLite file stays available if you switch the URL back.

Check the revision and start the backend.

```powershell
python -m alembic current
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

The revision should be `0013 (head)`. Open [API docs](http://localhost:8000/docs) or [API health](http://localhost:8000/api/health). A fresh database reports version `0.5.0` and zero projects, tasks, and ideas.

### 3. Start frontend in a second terminal

```powershell
cd apps/web
npm ci
npm run dev -- --hostname 127.0.0.1
```

Open http://localhost:3000.

### Linux / WSL / macOS backend activation

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
# Run the appropriate database setup above before starting the API.
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### Docker

The default Compose setup uses its existing named SQLite volume. For a fresh volume, run these commands from the repository root.

```bash
docker compose build
docker compose run --rm api python -m alembic upgrade head
docker compose up --build
```

For an existing volume, stop its API and back up the volume first. Use `docker compose run --rm api python -m alembic -x validate_legacy_sqlite=1 stamp 0001` before `upgrade head` if the database has never been versioned.

The optional PostgreSQL override starts a separate database container with a separate named volume. Add these entries to the local root `.env` and replace the placeholders with the same local password, using its URL-encoded form in the URL.

```dotenv
PROJECT_HQ_POSTGRES_PASSWORD=REPLACE_ME
PROJECT_HQ_POSTGRES_URL=postgresql+psycopg://project_hq:REPLACE_ME@db:5432/project_hq
```

```bash
docker compose -f docker-compose.yml -f docker-compose.postgres.yml build
docker compose -f docker-compose.yml -f docker-compose.postgres.yml run --rm api python -m alembic upgrade head
docker compose -f docker-compose.yml -f docker-compose.postgres.yml up
```

Compose publishes the API and web ports on loopback. PostgreSQL is reachable by the API inside the Compose network. The override uses its own URL, so it leaves the SQLite volume available when you switch back.

## Local identity sandbox

Run the [Keycloak identity sandbox](IDENTITY.md) to test disposable accounts with a separate PostgreSQL volume. The [workspace guide](WORKSPACES.md) covers creating a workspace, sharing it with an existing account, and the owner, editor, and viewer permissions.

The optional [local Copilot](COPILOT.md) uses Ollama for project summaries, task suggestions, priorities, and blocker analysis.

## Adopt an existing SQLite database

1. Stop the backend and back up the SQLite database. For the documented local setup, copy `backend/project_hq.db` to a safe location while the backend is stopped. If your database uses SQLite WAL mode, use SQLite's backup facility to include committed data in the WAL.
2. Keep the `DATABASE_URL` pointing to the existing SQLite database. Relative SQLite URLs use the shell's working directory, so run both Alembic and Uvicorn from `backend`.
3. Run the following from `backend`. The validation step compares the existing schema with the baseline. A successful stamp records the revision in `alembic_version` and leaves the application tables and rows in place.

```powershell
python -m alembic -x validate_legacy_sqlite=1 stamp 0001
python -m alembic upgrade head
python -m alembic current
```

If validation fails, stop and keep using the database with v0.4.1 while you review its schema on a backup copy. Databases inherited from older releases can have different column definitions. Switching to PostgreSQL starts a separate database. Moving rows from SQLite to PostgreSQL is a separate operation.

### Roll back locally

Stop v0.5.0 and point the v0.4.1 backend at a copy of your pre-upgrade SQLite backup. Retain the current database separately if it contains newer edits you need. Alembic's `downgrade base` drops the initial tables, so reserve it for disposable databases. Keep a PostgreSQL backup before applying future schema changes.

## Key API endpoints

- `GET /api/overview`
- `GET/POST /api/projects`; `GET/PATCH/DELETE /api/projects/{id}`
- `GET /api/projects/{id}/workspace`
- `GET/POST /api/tasks`; `GET/PATCH/DELETE /api/tasks/{id}`
- `GET/POST/PATCH/DELETE` for `/api/ideas`, `/api/research`, `/api/decisions`, `/api/milestones`
- `GET /api/search?q=...`
- `GET /api/activity`
- `GET /api/integrations/notion/status`
- `POST /api/integrations/notion/sync/{projects|tasks|ideas|research|decisions|milestones}`
- `POST /api/integrations/notion/sync-all`

Create and update requests return HTTP 422 with the field name when a value exceeds its column length or sends `null` to a field that requires a value. For a partial update, omit fields you want to keep. Use an empty string to clear an optional project link on an idea, research item, decision, or milestone. Tasks require a project.

## Notion sync safety notes

- The token belongs only in the backend environment, never in a `NEXT_PUBLIC_*` variable.
- Share each Notion database with the integration and match the property names/types in `NOTION_SETUP.md`.
- The initial sync can create pages in Notion for local records that do not have a mapping. Back up/review your target databases first.
- Mapped records sync in both directions using edit timestamps. If both sides changed since the last sync, Notion wins and the conflict is reported. Avoid editing the same record in both places at once.
- Sync never deletes Notion pages, and there is no automatic background sync in this release.

## Clean start and verification

Use the [manual test guide](MANUAL_TESTING.md) to repeat the SQLite, signed-in workflow, workspace isolation, and Copilot checks with disposable data.

Fresh migrations create empty tables. Create a project from the dashboard and add a task in the project workspace. Refresh to verify persistence. To test deletion, use records you created for the verification. Remove the test task before deleting its project because the API blocks deletion of projects with linked records. Keep the application bound to loopback until the release readiness checks are complete.

From `backend`, run `python -m unittest discover -s tests -v`. To include PostgreSQL, set `PROJECT_HQ_TEST_POSTGRES_URL` to a `postgresql+psycopg://` URL for a disposable database whose login can create schemas. The test creates and removes its own uniquely named schema. From `apps/web`, run `npm ci` and `npm run build`. See [build status](BUILD_STATUS.md) for verification results and outstanding checks.
