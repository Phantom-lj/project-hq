<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="apps/web/public/hq/logo-on-dark.svg">
    <img src="apps/web/public/hq/logo-on-light.svg" alt="Project HQ" width="224">
  </picture>
</p>

# Project HQ

A project and knowledge workspace that turns ideas into plans you can review, track, and share.

**[Try the live demo →](https://project-hq-nu.vercel.app/)**

The hosted demo uses synthetic projects, saves edits in your browser, and simulates AI responses. The full application supports configurable AI providers, sign-in, workspace permissions, and persistent database storage.

![Project HQ dashboard with project health, deadlines, progress, and recent activity](docs/images/portfolio-dashboard.jpg)

## Overview

Project plans, task progress, research, and decisions often live in separate tools. Project HQ keeps them together so a team can see what needs attention and trace the decisions behind the work. Copilot can suggest next steps or draft records. A person reviews the draft and explicitly approves what gets saved.

## Key features

- **Plan and execute.** Start from a blank project, a template, or an AI-generated draft. Manage tasks through My Tasks, Kanban, checklists, milestones, a calendar, and a timeline.
- **Keep knowledge searchable.** Store ideas, research, and decisions with Markdown and project links. Find records through workspace search or the command palette.
- **Review progress and risks.** Use calculated project health, deadlines, activity, and reports alongside on-demand Copilot briefings.
- **Control access.** The full app enforces owner, editor, and viewer roles on the server and limits AI context to authorized project records.

## Product screenshots

| Landing page | Projects |
| --- | --- |
| ![Project HQ landing page](docs/images/portfolio-landing.jpg) | ![Projects with status filters and progress](docs/images/portfolio-projects.jpg) |
| **Kanban board** | **Copilot proposal review** |
| ![Tasks grouped by status with move controls](docs/images/portfolio-board.jpg) | ![Simulated Copilot reply and editable record proposal](docs/images/portfolio-proposal.jpg) |
| **Knowledge Library** | **Mobile project workspace** |
| ![Ideas, research, and decisions in the Knowledge Library](docs/images/portfolio-library.jpg) | <img src="docs/images/portfolio-mobile.jpg" width="220" alt="Project workspace at mobile width"> |

## System architecture

```mermaid
flowchart LR
    Browser --> Web["Next.js and React"]
    Web -->|Full app| API["FastAPI"]
    API <-->|OpenID Connect| IdP["Keycloak"]
    API -->|SQLAlchemy and Alembic| DB["SQLite or PostgreSQL"]
    API -->|Provider adapters| Models["OpenAI, Gemini, Ollama"]
    Web -->|Static portfolio build| Demo["Browser data adapter"]
    Demo --> Store["Browser storage"]
    Demo --> Rules["Project-aware simulator"]
```

## Technology stack

| Layer | Tools |
| --- | --- |
| Frontend | Next.js App Router, React, TypeScript, CSS |
| API and data | FastAPI, Pydantic, SQLAlchemy, SQLite, PostgreSQL, Alembic |
| Identity and local environment | Keycloak, Docker Compose, Mailpit |
| Portfolio hosting | Static Next.js export on Vercel |

## AI and proposal approval

In the full application, the API checks project access, builds a bounded request, and routes it through a managed model, a workspace-supplied API key, or local Ollama. External sends require consent. When Copilot drafts changes, the user can edit them, exclude items, choose the destination, and confirm the selection. The server validates the approved records and guards against repeat submissions. [Architecture and data boundaries](docs/ARCHITECTURE.md)

## Hosted demo and full application

| | Hosted portfolio demo | Full application |
| --- | --- | --- |
| Workspace | Synthetic project records | Accounts and scoped workspaces in signed-in mode |
| Persistence | Browser storage with a reset option | SQLite or PostgreSQL |
| Copilot | Context-aware simulation in the browser | Configurable OpenAI, Gemini, or Ollama |
| Runtime | Static frontend | Next.js, FastAPI, and optional Keycloak and provider services |

## Run locally

For a local copy of the static showcase, use Node.js 22 and run:

```bash
cd apps/web
npm ci
npm run build:portfolio
python3 -m http.server 4173 --bind 127.0.0.1 --directory out
```

Open [the local preview](http://127.0.0.1:4173/). For the complete application, use [Docker Compose with Keycloak and PostgreSQL or standalone SQLite](docs/LOCAL_SETUP.md). [Vercel configuration and portfolio limits](docs/PORTFOLIO_DEPLOYMENT.md)

## Testing and verification

The repository includes backend regression tests for database migrations, identity, workspace isolation, Copilot, and proposal approval. The verification guide records the build and test results and explains how to reproduce them. [Testing](docs/TESTING.md)

## Roadmap

The portfolio showcase is live. The full application's roadmap tracks collaboration, integrations, broader accessibility coverage, and production readiness separately. [Roadmap](docs/ROADMAP.md)

## Author and license

Project by [Phantom-lj](https://github.com/Phantom-lj). The repository has no project-wide license file. Bundled [Inter](apps/web/public/hq/inter-OFL.txt) and [Space Grotesk](apps/web/public/hq/space-grotesk-OFL.txt) include their SIL Open Font License notices.
