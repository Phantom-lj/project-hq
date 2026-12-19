<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="apps/web/public/hq/logo-on-dark.svg">
    <img src="apps/web/public/hq/logo-on-light.svg" alt="Project HQ" width="224">
  </picture>
</p>

# Project HQ

Project HQ brings project planning, task execution, and team knowledge into one workspace. It is a full-stack portfolio project with two ways to try it: a browser-only showcase and a complete local application with accounts, workspaces, a database, and optional live AI.

## Interactive demo

The static demo is ready for local review. A public deployment URL will be added after deployment is approved. [Run the demo locally](docs/PORTFOLIO_DEPLOYMENT.md#preview-locally) · [Recruiter walkthrough](docs/portfolio-review/README.md)

The demo starts with **Project LUNA**, **Smart Energy Monitor**, and **Project HQ**. It uses synthetic records, context-aware simulated Copilot responses, and browser storage. The **Reset demo** action restores the sample workspace after confirmation.

## Screenshots

| Workspace dashboard | Task board |
| --- | --- |
| ![Portfolio dashboard with three sample projects](docs/images/portfolio-dashboard.jpg) | ![Portfolio task board with work grouped by status](docs/images/portfolio-board.jpg) |
| **Copilot proposal** | **Mobile project workspace** |
| ![Editable simulated Copilot proposal](docs/images/portfolio-proposal.jpg) | ![Mobile project workspace](docs/images/portfolio-mobile.jpg) |

## Features

- Create and edit projects, build plans from templates, and track tasks with filters, deadlines, subtasks, checklists, a board, and My Tasks.
- Review calculated project progress and health, milestones, activity, a calendar, a timeline, and daily briefings.
- Capture ideas, research, and decisions. Use Markdown, workspace search, and the Ctrl/Cmd+K command palette.
- Ask Copilot about authorized work, review editable proposals, and confirm selected changes before they are saved.

## Architecture

```mermaid
flowchart LR
    Browser["Browser"] --> UI["Next.js and React workspace"]
    UI -->|Full application| API["FastAPI"]
    API <-->|OIDC sign-in| ID["Keycloak"]
    API -->|Scoped SQLAlchemy queries| DB["SQLite or PostgreSQL"]
    API -->|Provider adapters and consent| AI["OpenAI, Gemini, or Ollama"]
    UI -->|Static portfolio build| Adapter["Browser demo adapter"]
    Adapter --> Storage["Local browser storage"]
    Adapter --> Rules["Context-aware simulation"]
```

| Layer | Implementation |
| --- | --- |
| Frontend | Next.js, React, TypeScript, scoped CSS, desktop and mobile layouts |
| Backend | FastAPI, Pydantic, and SQLAlchemy |
| Data | SQLite for standalone mode, PostgreSQL for the signed-in sandbox, and Alembic migrations |
| Identity and local tools | Keycloak, Docker Compose, and Mailpit for local email verification |
| Copilot | Provider-independent backend adapters for managed access, workspace keys, and local Ollama |

### Authentication and workspace access

In full mode, Keycloak owns sign-in and account verification. FastAPI establishes an application session and checks the selected workspace on data requests. Owner, editor, and viewer roles govern what an account can change. New full-app workspaces start empty. [Identity and authorization](docs/IDENTITY.md) · [Workspace rules](docs/WORKSPACES.md)

### AI and the database

The full app sends selected project context through the configured provider adapter. External requests require consent, and proposed record changes require human approval. Provider credentials are handled on the backend. The demo uses business rules in the browser and sends no external AI requests. Both modes use the same review UI. [Copilot architecture and setup](docs/COPILOT.md)

In the full app, SQLAlchemy models and Alembic revisions keep projects, tasks, knowledge records, workspace roles and Copilot history in the configured database. The demo uses its own versioned browser storage instead. [Application architecture](docs/ARCHITECTURE.md)

## Run locally

1. **Static demo.** From `apps/web`, run `npm ci` and `npm run build:portfolio`. Serve the `out` folder. [Exact preview and Vercel settings](docs/PORTFOLIO_DEPLOYMENT.md)
2. **Full app.** Start a disposable PostgreSQL, Keycloak, Mailpit, API and web stack with the [local identity guide](docs/IDENTITY.md). The [installation guide](docs/LOCAL_SETUP.md) also covers standalone SQLite.

## Verification and limits

See [BUILD_STATUS.md](docs/BUILD_STATUS.md) for actual build, lint, migration, regression and browser results. The static demo stores changes per browser and origin. It does not include shared accounts, live AI, attachments, integrations or live backend synchronization. The full application retains its existing features and local setup.

[Roadmap and deferred work](docs/ROADMAP.md)
