# Project HQ fast-track MVP

Focus on a polished local app that takes a user from registration to completing a project. The [full roadmap and launch checklist](docs/ROADMAP.md) retain the long-term product scope and production gates. Record sprint evidence in [Build Status](docs/BUILD_STATUS.md).

## Completed local MVP checklist

- [x] **Sprint 1 — Verify the foundation.** Verified migrations, empty installs, persistence, the production build, and workspace boundaries on disposable data. [Sprint 1 evidence](docs/BUILD_STATUS.md#fast-track-mvp--sprint-1-2026-12-10)
- [x] **Sprint 2 — Redesign the frontend.** Shipped the responsive dashboard, navigation, project views, task board and editor, Knowledge, and Settings. The redesign used existing CSS and the browser's built-in dialog after evaluating Tailwind CSS and shadcn/ui. [Sprint 2 evidence](docs/BUILD_STATUS.md#fast-track-mvp--sprint-2-2026-12-10)
- [x] **Sprint 3 — Complete the essential journey.** Verified registration, email confirmation, workspace creation, project creation, task management, and project completion through the UI. [Sprint 3 evidence](docs/BUILD_STATUS.md#fast-track-mvp--sprint-3-2026-12-10)
- [x] **Sprint 4 — Add a basic AI Copilot.** Verified four read-only requests using authorized project data and a real local model. [Sprint 4 evidence](docs/BUILD_STATUS.md#fast-track-mvp--sprint-4-2026-12-10)
- [x] **Sprint 5 — Test the MVP end to end.** Tested two disposable accounts, realistic projects created in the UI, owner and viewer behavior, revocation, and Copilot. [Sprint 5 evidence](docs/BUILD_STATUS.md#fast-track-mvp--sprint-5-2026-12-10)
- [x] **Verify the focused task flow.** Rechecked default SQLite Compose and the signed-in flow at 1280 and 360 CSS pixels. On both, the task stayed In Progress after reload. The signed-in flow ran with Copilot disabled. [Follow-up evidence](docs/BUILD_STATUS.md#core-task-flow-follow-up-2026-12-10)

Use the [manual test guide](docs/MANUAL_TESTING.md) to repeat these checks. The functional baseline is tagged `v0.5.0-mvp`.

## Completed UI/UX refinements

- [x] **Project and task creation.** Verified the first-project action, keyboard editing, and draft protection. [Browser evidence](docs/BUILD_STATUS.md#uiux-refinement--creation-and-search-2026-12-11)
- [x] **Search.** Verified that results follow the submitted query and open matching records. [Browser evidence](docs/BUILD_STATUS.md#uiux-refinement--creation-and-search-2026-12-11)
- [x] **Task board.** Verified desktop board scrolling and compact mobile status groups, with saved status changes by button. [Browser evidence](docs/BUILD_STATUS.md#uiux-refinement--task-board-2026-12-11)
- [x] **Navigation.** Verified authorized workspace, project, and tab restoration, browser history, and visible tabs at 360 × 800. [Browser evidence](docs/BUILD_STATUS.md#uiux-refinement--navigation-2026-12-11)

## Retained foundation

- SQLite and PostgreSQL, Alembic migrations, and empty installations.
- Keycloak authentication, secure application sessions, workspace architecture, and server-side data isolation.
- Existing project, task, idea, research, decision, milestone, and search functionality. Preserve working controls and show unfinished features only once their workflows are available.

## Deferred requirements

- Email invitations, ownership transfer, advanced membership management, and additional roles.
- Self-service account and workspace deletion and legacy database ownership adoption.
- Advanced notifications and collaboration, and external integrations.
- Advanced document retrieval (RAG) and autonomous AI actions.

Keep deferred work open in the full backlog. Keep the app local until the production and security gates in the launch checklist have passed.
