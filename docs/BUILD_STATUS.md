# Build status — v0.5.0 Database Foundation

## v0.4.1 baseline

- The working tree was clean on `feature/v0.5-foundation` at `d36b6fc`. The local `.env`, SQLite database, Python virtual environment, and generated frontend files were ignored by Git.
- The existing backend lifecycle test passed (1 test).
- The production build failed at `apps/web/app/page.tsx:172`. TypeScript rejected a task check in a table reached only after the task view had already returned. Removing the unreachable button restored the build.
- The existing SQLite file had eight application tables and zero projects, tasks, and ideas when queried read-only. The earlier app created and patched its schema at startup.

## v0.5.0 verification

- Backend lifecycle and migration suite passed (4 tests), including PostgreSQL 18.4 and SQLite. The tests verified startup refuses an uninitialized database, all eight application tables start empty, a second upgrade preserves rows, and Alembic reports no schema differences. Downgrade and re-upgrade were exercised on disposable databases. Python compilation and `pip check` passed.
- The API tests covered project, task, idea, research, decision, and milestone CRUD, persistence across app restarts, invalid references, linked-record deletion protection, case-insensitive search, activity, and Notion status.
- Validated adoption preserved an existing project in a test SQLite file and rejected a mismatched schema. The same CLI workflow reached `0001 (head)` on a backup copy of the existing local SQLite database. The live file was inspected read-only.
- `npm run build` passed with the existing dependencies and after a clean `npm ci` from the lockfile in a temporary directory. Both builds completed TypeScript checks and prerendering. npm reported deprecations and blocked two dependency install scripts under its local policy. On a disposable PostgreSQL instance, the browser showed the empty state, created a project and linked task, edited the task, and showed the edit after reload. Deletion was covered by the API suite.
- Both Compose YAML files parsed. Published API and frontend ports bind to loopback, and the PostgreSQL override publishes no database port.

## v0.5.0 hardening

- Upgraded Next.js from 15.5.3 to 16.5.1 on the Active LTS line, with React and React DOM 19.3.1. Updated the compatible lint package and resolved the transitive `cross-spawn` advisory in the lockfile. A clean `npm ci`, production build with TypeScript checks, and npm audit passed. The audit reported zero known vulnerabilities. [Next.js support policy](https://nextjs.org/support-policy) · [Next.js 16.5.1 release](https://github.com/vercel/next.js/releases/tag/v16.5.1)
- The four backend tests passed with SQLite and PostgreSQL 18.4. The lifecycle tests now check field-specific HTTP 422 responses for overlong values and explicit nulls in create and update requests, unchanged rows after rejected requests, exact-limit input, unrestricted text, empty PATCH requests, and clearing optional project links with an empty string. Python compilation and `pip check` passed.
- Docker Engine 29.1.3 and Compose 2.40.3 in Ubuntu WSL built and ran both images against a fresh PostgreSQL 17.12 volume. Alembic applied revision `0001` and the browser showed an empty dashboard. I created a test project, recreated all three containers with the same PostgreSQL volume, and verified the original project ID through the API and the project name in the browser. The test stack used loopback ports and had no SQLite mount.

## Local identity and sessions

- Docker Compose built and started the API, Next.js, Keycloak 26.8.2, Mailpit, and a separate PostgreSQL database on loopback. Alembic reached `0002 (head)`. The production Next.js build passed.
- The browser reached the Project HQ sign-in screen, registered a disposable account through Keycloak, and received its verification email in Mailpit. With a verified test account, the browser confirmed sign-in, session persistence after reload, and sign-out. Live HTTP integration checks also completed email verification, password recovery, sign-in with the new password, and provider-initiated session revocation. The old password and a revoked session cookie were rejected.
- Seven backend tests passed with the separate PostgreSQL regression target enabled. Identity tests cover invalid state and token claims, expiration, sign-out origin, revocation, and access denial for signed-out and signed-in callers. Syntax compilation and `pip check` passed.
- Identity mode denies project, search, activity, AI, integration, and count endpoints at the API. Integration testing used disposable accounts and PostgreSQL storage. The live SQLite database had no mount in the sandbox.

## Workspace authorization

- Alembic reached revision `0003` in a disposable Compose PostgreSQL database. The production Next.js build and `alembic check` passed. Eight backend tests passed with the separate PostgreSQL target enabled, including the legacy adoption path, schema consistency, session identity, and the workspace authorization regressions.
- Two verified disposable Keycloak accounts exercised the running API. Tests rejected guessed workspace and record IDs, cross-workspace changes and relationships, and attempted role escalation. Search, activity, counts, and local AI stayed within the authorized workspace. Sharing gave a viewer read access, promotion granted editor writes, and removing membership blocked the next request. Notion access in workspace mode was denied.
- In the browser, the workspace picker opened the selected workspace's project, then switched to a fresh empty workspace. The SQLite regression fixture preserved an existing unassigned project, kept it out of workspace results, and verified that downgrading a database with workspace data is blocked.

## Fast-track MVP — Sprint 1 (2026-12-10)

- All eight backend tests passed with the disposable PostgreSQL target enabled. The suite covers core record operations, search, migrations, session validation, and workspace roles and isolation. Alembic reported no schema differences on SQLite or PostgreSQL.
- Next.js 16.5.1 built for production in Docker and the frontend returned HTTP 200. The clean dependency install reported zero known npm vulnerabilities and an ESLint 9 deprecation notice.
- The default Docker Compose SQLite volume migrated from empty to `0003 (head)` and returned zero projects. A test project kept its ID and payload after restarting the API. The first restart probe hit a connection reset while the API was starting. A retry with a readiness check passed.
- The local Keycloak and PostgreSQL stack reached `0003 (head)`. Two disposable accounts signed in. The API rejected signed-out access, requests without a workspace, cross-workspace reads and writes, and writes from missing or untrusted origins. Search omitted the other workspace's record and the shared-workspace Notion endpoint denied access.
- In the browser, a disposable account signed in, opened an existing project, and switched to an empty workspace. The first empty-state assertion looked for the wrong text. The browser showed zero projects, the first-project prompt, and no project from the previous workspace.
- The focused checks found no blocking application defect. The shared-workspace dashboard still offers an unavailable Notion setup action, and the current frontend shows write controls to viewers even though the API denies those writes. Address both in Sprint 2 after design approval. The full registration-to-completion browser journey and the real Copilot are pending.
- Modified files were `FAST_TRACK_MVP.md`, `docs/ROADMAP.md`, and `docs/BUILD_STATUS.md`. The roadmap retains the original backlog and production gates. Verification used disposable databases. The live SQLite database was untouched.

## Fast-track MVP — Sprint 2 (2026-12-10)

- The shared layout puts the workspace selector, account, and scoped search in one header. Desktop navigation becomes a menu on phones. Knowledge groups Ideas, Research, and Decisions. Settings retains owner member management and the existing local assistant. Shared workspaces hide Notion setup, while legacy mode retains sync when configured.
- The project list has independent name, area, and status filters. The task board has its own title, status, and priority filters. The shared record editor uses the browser's modal dialog for keyboard focus and Escape, renders prerequisite tasks as checkboxes, and displays field-specific server errors. Viewers can open task details in read-only mode. The API still authorizes reads and writes.
- Next.js 16.5.1 passed the Docker production build with TypeScript checking and prerendering. Compose started the redesigned app against the disposable Keycloak and PostgreSQL stack, and Alembic reported `0003 (head)`. All eight backend tests passed (2.869 seconds), including PostgreSQL and SQLite. The standalone Windows build command could not find npm. The first container test run needed the test directory mounted read-only because the production backend image excludes it.
- Browser checks covered the empty state, creating and filtering a project, opening project details, creating and editing tasks, moving a task to Review, persistence after reload, scoped search, Knowledge navigation, and Settings. Escape closed the task editor and restored focus. A rejected overlong task title displayed a readable error, and a selected prerequisite was still checked after saving and reopening.
- At 390 CSS pixels, the mobile menu reached Tasks, the status filter showed one column, and the page had no horizontal overflow. A disposable viewer could open a task without create, edit, move, delete, or save controls. The API independently returned HTTP 403 when that account tried to edit the task.
- Frontend files changed were `app-shell.tsx`, `project-list.tsx`, `task-board.tsx`, `record-editor.tsx`, `workspace-ui.css`, `globals.css`, `layout.tsx`, `page.tsx`, `identity.tsx`, and `workspaces.tsx` in `apps/web/app`. The redesign used existing CSS and the native dialog, with no additional UI packages. The live SQLite file was outside the test stack.
- The full registration-to-project-completion journey, exhaustive responsive and accessibility coverage, and live Notion sync were outside this sprint's verification. Sprint 3 has not started.

## Fast-track MVP — Sprint 3 (2026-12-10)

- A fresh disposable account registered in the browser, received its verification email in local Mailpit, followed the link, set its initial password, and arrived in Project HQ without a workspace. Creating its first workspace showed an empty dashboard.
- Through the UI, the owner created a project and two tasks, added assignees and a due date, and linked one task as the other's prerequisite. Both reached Done. The owner set the project status to Completed and progress to 100 percent. After browser reload, the Completed filter still showed the project and its detail page showed zero open tasks.
- A separate sign-in confirmed the saved project, both task statuses, the due date, assignees, and prerequisite through the live API. A different disposable account could not list or open the project, and its workspace search did not return it.
- All eight backend regression tests passed in 2.877 seconds with disposable SQLite and PostgreSQL. The browser used the Sprint 2 production image. The initial automated date fill did not persist, and an automated click on a horizontally clipped board column opened the wrong control. Native keyboard input saved the date and completed the task transitions.
- No application blocker required a code change. Modified files were `docs/ROADMAP.md` and `docs/BUILD_STATUS.md`. The test stack used the local Keycloak, Mailpit, and PostgreSQL sandbox. It did not mount the live SQLite database. Sprint 4 has not started.

## Fast-track MVP — Sprint 4 (2026-12-10)

- Added four project presets backed by Ollama 0.40.21 and the local Qwen 2.5 1.5B model. The API verifies session, origin, workspace role, and project access before assembling context. It uses selected fields and at most 16 task records and provides no action tools or database writes. The earlier rules-based assistant remains available.
- The production Next.js build passed with TypeScript and prerendering. All nine backend tests passed in 3.276 seconds with disposable SQLite and PostgreSQL. The new regression covers disabled and failing providers, invalid inputs, cross-workspace data exclusion, viewer permissions, revoked membership, context size, and unchanged records and activity. Initial test runs needed a fixture syntax correction and a retry after the disposable PostgreSQL container became healthy.
- All four presets generated actual local responses through the running API. In a synthetic event project, priority advice identified the blocked hall booking and blocker analysis connected it to the volunteer schedule. A viewer could generate advice after obtaining workspace membership and could still not edit the project. A foreign project or workspace produced HTTP 404. Ollama had no published port, ran on an internal network, and the API container mounted no volumes.
- An early response confused a task deadline with a project deadline. The final UI displays recorded facts from the database next to the AI response. A browser retest of a completed project showed the correct progress and task counts, and the generated summary did not invent a date or next step. Suggestions can still overlap existing tasks and need human review.
- Stopping Ollama produced a clear HTTP 503 from the live API.
- Sprint 4 changed `backend/app/copilot.py`, `backend/app/main.py`, `backend/app/workspace_data.py`, and `backend/tests/test_identity.py`. The frontend changes are in `apps/web/app/copilot.tsx`, `app-shell.tsx`, `page.tsx`, and `workspace-ui.css`. Setup and evidence are in `docker-compose.copilot.yml`, `README.md`, `docs/COPILOT.md`, `docs/ROADMAP.md`, and this file.
- Verification stayed local and the live SQLite file was untouched. RAG, autonomous actions, per-workspace Copilot configuration, and production usage limits remain open. Sprint 5 has not started.

## Fast-track MVP — Sprint 5 (2026-12-10)

- A fresh loopback-only Compose sandbox used new PostgreSQL and Keycloak volumes, local Mailpit, and the previously downloaded local Ollama model. Alembic applied `0001` through `0003`. The API container had no mounted volumes and Ollama ran on an internal network with no published port.
- Two disposable accounts registered and verified their email in the browser. Each created its own workspace from an empty dashboard. The projects were a neighborhood tool library and a winter bird survey. The tool library owner used the UI to create two linked tasks, an idea, a research record, a decision, and a milestone. The owner completed the tasks and milestone and set the project to Completed at 100 percent. Reload and a fresh session confirmed the saved result.
- In both directions, the other account's workspace, project, and records were absent from the relevant UI and search. A temporary viewer could read tasks and use Copilot without write controls. Switching workspaces cleared the old Copilot response, and removing membership hid the shared workspace on the next sign-in. Live API checks independently rejected signed-out access and cross-workspace project and Copilot requests. The initial API smoke hit a host connection interruption and passed on retry.
- All four Copilot requests generated real local responses from the UI. Blocker analysis identified the storage-room approval and its dependent task. The bird survey summary used its own data. Stopping Ollama displayed an actionable error, and the task board remained usable. The task editor rejected an overlong title and kept the dialog open with a field error.
- Fixed a navigation race that briefly displayed interactive controls before the selected view finished loading. The frontend now waits for that view's data, cancels superseded requests, and keeps controls mounted during background refresh. With the API paused and resumed, the old controls stayed hidden and the first status choice survived a background task update. At 390 CSS pixels, the phone menu and filtered task board fit without horizontal page overflow. Some automated board clicks needed keyboard activation during the original walkthrough.
- Fixed the priority prompt after an AI response mistook a project note for a task dependency. Priority requests now include the recorded prerequisites for each task and omit the ambiguous note. A regression test checked the actual model request, and the final browser retest recommended the survey checklist without inventing that relationship. Advice still needs human review.
- The final Next.js production build passed TypeScript checking and prerendering. All ten backend tests passed in 3.393 seconds with disposable SQLite and PostgreSQL, including the new Copilot prompt regression.
- Sprint 5 changed `apps/web/app/page.tsx`, `backend/app/copilot.py`, `backend/tests/test_copilot.py`, `docs/ROADMAP.md`, and this file. The local MVP acceptance run passed. The wider production, security, and release checklist stays open. The sandbox was stopped and the live SQLite database was untouched.

## Core task flow follow-up (2026-12-10)

- Tested commit `406cbf4b410c642fdd737ea0a783da62bc1c5252` from a verified Git archive. The local reference is `codex/core-task-flow-9a61`.
- Verified default Docker Compose with a fresh named SQLite volume before changing the UI, then repeated it from the final commit. Alembic applied `0001` through `0003`, the frontend returned HTTP 200, and the database started with zero projects, tasks, and ideas. A project and its In Progress task kept their IDs and data after API container recreation. The initial probe used an unsupported task-detail route, and the loopback port briefly reset after recreation. The project detail endpoint and a readiness retry verified persistence.
- Sign-in now opens the sole authorized workspace automatically. Saving a project opens its Tasks tab. Project-level task creation selects that project and starts at Todo. **Move to In Progress** saves directly from the task row. The project summary cards stay on Overview so the Add task button is visible sooner on phones.
- Two disposable users signed in to separate empty workspaces using the Keycloak and PostgreSQL Compose stack with Copilot disabled. At 1280 CSS pixels, a click moved the task to In Progress. At 360 CSS pixels, Add task was in the initial project Tasks viewport, there was no page-wide horizontal overflow, and Enter moved the task. Both tasks remained In Progress after a browser reload and reopening the project.
- The final production frontend build passed TypeScript checking and prerendering. All ten backend tests passed in 3.431 seconds on the disposable SQLite and PostgreSQL test targets. No blocker remains in the tested flow. Both test stacks were stopped, and the live SQLite database was outside both setups.

## Manual test guide

- Added a [manual test guide](MANUAL_TESTING.md) for the verified local commit, including disposable setup, the signed-in workflow, workspace isolation, and optional Copilot. All seven Bash blocks passed syntax validation. Docker Compose validated the SQLite, signed-in, and optional Copilot configurations. The most recent application test results are recorded in the core task flow follow-up above.

## User-reported manual acceptance (2026-12-11)

The user reported **29 of 29 checks passed** in first-use testing across environment setup, application startup, account registration and verification, core project management, AI Copilot, and workspace isolation and data persistence. This is the user's manual acceptance result. Separate automated and migration results appear below.

## Functional local MVP baseline

The baseline includes empty SQLite and PostgreSQL installs with Alembic migrations, local Keycloak sign-in and sessions, server-side workspace isolation, the desktop and narrow-screen project and task flow, basic knowledge and search, and optional read-only local Copilot.

### Independent baseline verification (2026-12-11)

- All 48 application, test, infrastructure, and Compose files in the working copy matched the previously verified source snapshot `406cbf4b410c642fdd737ea0a783da62bc1c5252`. Verification used its Git archive.
- All **10 backend tests passed** in 3.046 seconds. The suite covered SQLite and PostgreSQL lifecycle and migration checks, compatible legacy SQLite adoption, session and workspace boundaries, and Copilot scope and request handling.
- The Docker frontend production build passed with TypeScript checking and static prerendering.
- Fresh SQLite and PostgreSQL both upgraded through revisions `0001` to `0003 (head)`. `alembic check` reported no new upgrade operations in either database.
- The Git audit checked 63 eligible files and found no live database, local environment file, generated dependency, private-key file, or common credential signature. Added ignore rules for local private-key and credential-container files. The isolated verification stack was stopped and all existing databases and Docker volumes were preserved.

### Approved Git baseline

The user approved the local commit `Establish the functional local MVP baseline` and annotated tag `v0.5.0-mvp`. The next phase starts with a review of the current frontend before UI/UX refinement.

## UI/UX refinement — creation and search (2026-12-11)

- The empty dashboard now shows Create project before the metrics. New project and task editors show the required fields first, keep optional fields available under a disclosure, and use P2 as the default priority. The first input receives focus and Save remains visible as details scroll. A discard confirmation protects modified project and task drafts.
- Search now labels results with the last submitted query and opens matching projects and records directly through the existing workspace-scoped API.
- The Next.js production build passed, including TypeScript checks and prerendering. Local browser checks passed at 360 × 800 with an empty and a populated workspace. Create project and Save were visible without scrolling, including with task options expanded. An optional priority and assignee persisted, and the saved In Progress task opened from search after reload.
- On desktop, keyboard checks passed for creating a project and a task, retaining and deliberately discarding a draft, moving a task to In Progress, and opening project and research results. The empty-results view and unchanged results heading while typing a different query passed.
- Verification used a disposable local Keycloak and PostgreSQL stack. The live SQLite database was outside the sandbox.

## UI/UX refinement — task board (2026-12-11)

- The desktop board shows scroll controls when some columns are out of view. At 1280 CSS pixels, the controls reached the Done column and returned to the first column. Pressing Enter on Move to Done moved a task out of Review and put focus on the moved card.
- At 360 × 800, the board showed populated statuses in a compact vertical list and put empty statuses together in one disclosure. The page had no horizontal overflow. Adding from the empty Backlog group opened the task editor with Backlog selected.
- On the narrow view, the Move to In Progress button saved a Todo task. When the active filter hid the moved task, focus returned to the filter and its selection was retained. Both desktop and narrow-screen status changes persisted after reload. Title and priority filters also passed.
- The Next.js production build passed with TypeScript checking and prerendering. Verification ran in a disposable Keycloak and PostgreSQL stack with no live SQLite mount. The first fixture connection ran before the stack was ready and passed on retry.

## UI/UX refinement — navigation (2026-12-11)

- The browser address now records the current workspace, project and project tab. Reload uses that address after checking workspace membership and requesting the project through the workspace-scoped API. Browser Back and Forward restore the previous and next selections. The scope is the current browser URL and session.
- Desktop browser verification passed for reload on a project's Research tab, Back and Forward between tabs and the project list, and Back to the previous project and tab after switching workspaces.
- At 360 × 800, all five project tabs fit within the viewport in a two-row grid. Each button measured 44 CSS pixels tall and the page had no horizontal overflow. Enter opened Milestones, reload preserved it, and Back returned to Research.
- An out-of-workspace project link returned to the current workspace's project list. A second disposable account following a private workspace link saw the workspace chooser, including after reloading the fallback URL. Neither check displayed restricted project content.
- The Next.js production build passed TypeScript checking and prerendering. The disposable local Keycloak and PostgreSQL stack reached Alembic `0003 (head)`. The live SQLite database was outside the test stack.
- Before the local Git checkpoint, the combined frontend passed `npm run build` again in a network-disabled container with no data volumes. The browser results above come from the individual refinement passes.

## Remaining checks and limits

- Collaboration items remain deferred, including invitations, ownership transfer, expanded roles and membership management, self-service account and workspace deletion, legacy ownership adoption, and advanced notifications.
- Older SQLite files with different column definitions need schema review on a backup copy. Moving data between SQLite and PostgreSQL is outside the verified migration workflow.
- The local Copilot uses selected structured project data. Advice can be inaccurate or repeat work and needs review. Document retrieval, autonomous actions, per-workspace model controls, and production usage limits remain open.
- Live Notion sync, workspace integrations, external email delivery, and production Keycloak configuration remain unverified. Accessibility coverage beyond the tested flows, CI, staging, operational readiness, and public launch are tracked in the [full roadmap](ROADMAP.md).
