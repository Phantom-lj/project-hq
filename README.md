# Project HQ v0.4.1 — Clean foundation

A calm, light-theme project operating system for your portfolio. This package combines the v0.3 Notion integration milestone and v0.4 project-workspace milestone in one release.

## What's new in v0.4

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
- Pull existing mapped Notion pages into SQLite and push unmapped local records into configured Notion databases.
- Timestamp-based two-way sync for mapped fields; conflicts are reported and Notion wins; manual sync only.
- Settings screen reports connection state and lets you sync configured databases.
- See [`NOTION_SETUP.md`](./NOTION_SETUP.md) for database property requirements and exact setup steps.

### Still intentionally not included
- Authentication, user roles, or multi-tenant authorization.
- Background sync, Notion webhooks, and automated conflict resolution (timestamp-based conflicts are reported; Notion wins).
- Full LLM/RAG project agent.
- Production deployment hardening.

## Stack

- Frontend: Next.js 15, React 19, TypeScript
- Backend: FastAPI, SQLAlchemy
- Local database: SQLite
- External source: Notion API (optional)
- Containerization: Docker Compose

## Requirements

- Node.js 20.9+
- Python 3.11+
- npm
- Docker optional

## Run locally (Windows PowerShell)

### 1. Configure environment

From the repository root:

```powershell
Copy-Item .env.example .env
```

You can leave Notion variables blank while testing the local app. To use Notion, follow `NOTION_SETUP.md` and set the token/data-source IDs in `.env`.

### 2. Start backend

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Open http://localhost:8000/docs to inspect the API.

### 3. Start frontend in a second terminal

```powershell
cd apps/web
npm ci
npm run dev
```

Open http://localhost:3000.

### Linux / WSL / macOS backend activation

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Docker

From the repository root:

```bash
docker compose up --build
```

## Existing v0.2 local database

The backend performs additive SQLite migrations at startup for `projects.documents_url`, `tasks.depends_on`, and `tasks.document_url`. Keep a backup of `backend/project_hq.db` before upgrading an existing database.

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

## Notion sync safety notes

- The token belongs only in the backend environment, never in a `NEXT_PUBLIC_*` variable.
- Share each Notion database with the integration and match the property names/types in `NOTION_SETUP.md`.
- The initial sync can create pages in Notion for local records that do not have a mapping. Back up/review your target databases first.
- Mapped records sync in both directions using edit timestamps. If both sides changed since the last sync, Notion wins and the conflict is reported. Avoid editing the same record in both places at once.
- Sync never deletes Notion pages, and there is no automatic background sync in this release.

## Clean start and verification

Fresh installations create an empty SQLite database; no sample projects are seeded. Existing databases and Docker volumes are preserved. Do not copy an old database into a fresh installation if you want an empty workspace. Create projects from the dashboard. Project deletion is blocked while linked records exist; remove or reassign them first. The root `.env` is loaded by the backend. This release is local-only and has no authentication; do not expose it publicly.

From `backend`, run `python -m unittest discover -s tests -v`. From `apps/web`, run `npm ci` and `npm run build`. See docs/BUILD_STATUS.md for actual verification and outstanding checks.
