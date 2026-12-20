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

## Priority 5 — Sprint 5A provider interface (2026-12-12)

- Added a shared text request and provider error interface in `backend/app/ai_provider.py`. Moved the Ollama request and response handling into `backend/app/ollama_provider.py`. The four presets in `backend/app/copilot.py` keep the same API, authorization, context limits, and response shape.
- All 11 backend tests passed in 3.364 seconds. The fake provider passed all four presets through the real Copilot route and received no calls for unauthorized or invalid requests. Adapter tests covered the Ollama request format, timeouts, unavailable responses, and blank replies. The first run exposed a missing test import and an incorrect error-message assertion. Both were fixed before the passing run.
- All four presets returned nonempty answers through real Ollama using Qwen 2.5 in a disposable local Keycloak and PostgreSQL stack. Context and recorded facts matched the test project. Its records and activity were identical before and after the four requests. The fresh database reached Alembic `0003 (head)`, and the API had no mounted data volumes.
- The frontend was outside this change. External providers, API credentials, conversation history, and proposed record changes remain open for later sprints.

## Priority 5 — Sprint 5B external adapters (2026-12-12)

- Added backend OpenAI Responses and Gemini generateContent adapters, environment-based BYO keys, and an optional Compose override. External requests require an explicit provider, an enabled workspace, and an owner or editor session. Ollama continues to serve the existing Copilot screen. No migration or frontend change was needed.
- Configurable model IDs, timeouts, and token and rate limits apply to external calls. The rate and concurrency limits are per process and reset on restart. Provider errors are translated to safe application messages.
- All **17 backend tests passed** in 3.301 seconds on disposable SQLite and PostgreSQL. Simulated HTTP covered both request formats, responses, invalid credentials, quotas, timeouts, outages, refusals, and incomplete replies. Signed-in tests covered missing keys, workspace and role boundaries, and explicit provider selection. The first run found a test assertion that counted adapter construction instead of generation. The corrected test verifies that denied requests never generate an answer.
- Both external providers returned disabled errors in the running disposable stack. All four presets still generated real Ollama answers without altering the disposable project. The Compose override validated and the isolated PostgreSQL database was at Alembic `0003 (head)`.
- Live OpenAI and Gemini calls remain unverified because no test keys were supplied. The disposable stack was stopped with its volumes retained. AI settings and saved credentials are Sprint 5C work.

## Priority 5 — Sprint 5C workspace AI settings (2026-12-12)

- Added workspace-scoped settings and provider records in Alembic `0004`, owner-only API routes, and a Settings panel. Owners can save a provider and model, test a saved connection with a synthetic prompt, replace or remove a key, and enable or disable external AI. Provider keys are encrypted using a separate server secret and bound to their workspace and provider. API responses expose configured status only.
- Saved settings take precedence over the Sprint 5B environment preview. Copilot offers the saved default to owners and editors with confirmation before each external send. Viewers can still use local Ollama.
- All 18 backend tests passed in 3.668 seconds. The suite verified encryption, secret-free responses and validation errors, refusal to read a credential copied to another provider, workspace and role restrictions, and key replacement and removal. The production build passed compilation, TypeScript, and prerendering.
- The disposable PostgreSQL database upgraded from `0003` to `0004`, retained both existing test projects, and passed `alembic check`. Signed-in API verification exercised provider/model settings, synthetic key save/replace/remove for both cloud providers, workspace isolation, disable behavior, and a real Ollama connection test and Summary request.
- Browser checks were blocked when the Windows sandbox failed to start the browser tool. Live OpenAI and Gemini calls remain unverified because no test keys were supplied. No disposable project content was sent to a cloud provider.

## Priority 5 — Sprint 5D project chat (2026-12-12)

- Added free-form Chat and kept the original Presets. Migration `0005` adds private threads and paired successful exchanges scoped to a workspace, project, and account. Selecting another provider starts a separate conversation. Chat sends selected structured project records and up to three recent exchanges. External sends require confirmation each time.
- All 19 backend tests passed in 4.225 seconds. Coverage included cross-project, cross-workspace, and same-workspace account isolation, membership removal, provider selection, context scope across all six record types, external confirmation, stale-turn rejection, failure without partial history, and history cleanup after deletion of a disposable project.
- In the running local stack, two disposable accounts verified history could not be read or appended to by the other account. Real Ollama answered a question and follow-up, the owner retrieved both exchanges, and the Summary preset still worked. Project records remained unchanged. Both exchanges survived API container recreation, and the stack was then stopped with its volumes retained.
- Next.js compilation, TypeScript, and prerendering passed. The disposable PostgreSQL database upgraded from `0004` to `0005`, retained all three preexisting test projects, and passed `alembic check`.
- Browser checks were blocked at Windows browser-tool startup. Cloud selection and consent were exercised with simulated providers. Live OpenAI and Gemini chat remain unverified without test API keys. Record proposals and writes are deferred to Sprint 5E.

## Priority 5 — Sprint 5E record proposals (2026-12-12)

- Added a provider-independent proposal shape, an editable per-item preview, destination and update-target selection, and explicit approval or discard. New plans and reports use Research records. Approved batches reuse the existing record services and store a receipt and activity tied to the source Copilot reply.
- All 20 backend tests passed in 4.374 seconds. Tests covered unauthorized users and destinations, invalid model output and edited values, complete rollback of an invalid batch, stale update previews, exact normalized title duplicates, approval retries, source tracking, and discard.
- Real local Ollama generated two structured proposals in the disposable stack. Two overlapping approvals for separate drafts with the same destination and title produced one record and one duplicate rejection on PostgreSQL. Retrying the winning approval returned its original receipt. Viewer, foreign destination, missing confirmation, overlong title, and cancellation checks also passed.
- The Next.js production build passed compilation, TypeScript checking, and prerendering. The disposable PostgreSQL upgrade to `0006` preserved all five existing test projects and passed `alembic check`.
- Browser startup failed, so the preview was not exercised in a browser. Live cloud proposal generation remains unverified without test keys. Paste import is deferred to Sprint 5F.

## Priority 5 — Sprint 5F text and Markdown import (2026-12-12)

- Added **Copilot → Import** for owners and editors. The original is saved as a linked Research record independently of AI. Markdown previews as literal text. Source content is limited to 16,000 UTF-8 bytes.
- Optional extraction uses the saved original and reuses the proposal editor, destination selection, explicit approval, duplicate checks, receipts, and source activity from Sprint 5E. External extraction requires its own confirmation. Imports and approval drafts remain managed by the importing account.
- All 21 backend tests passed in 4.887 seconds. Tests covered exact content preservation, saving with AI disabled, oversize and malformed input, workspace and account restrictions, simulated cloud consent, stale source detection, discard, and repeat approval.
- The signed-in disposable API saved both formats exactly and denied cross-workspace access. Real Ollama extracted a task from Markdown. Approval saved the edited task in a second project, the retry returned the same receipt, and the original was unchanged. The imports and proposal state survived API recreation. The stack was then stopped with volumes retained.
- The Next.js production build passed. PostgreSQL migrated from `0006` to `0007` with all eight existing test projects preserved, and `alembic check` passed. Browser verification was blocked at Windows browser-tool startup. Live cloud extraction remains unverified without test keys.

## Sprint 5G — Local verification, 2026-12-12

- Tested the uncommitted 5A–5F working tree on the disposable Compose stack. API and web image builds succeeded, Alembic found no drift, and all 21 backend tests passed in 4.830 seconds including SQLite and PostgreSQL migrations, workspace and credential isolation, viewer restrictions, approval, cancellation, validation and duplicate prevention.
- Extended backend/tests/test_cloud_providers.py with simulated revoked credentials, timeout and outage cases. Extended backend/tests/test_identity.py to check that an instruction in a task stays out of system rules and that a rejected deletion proposal leaves tasks unchanged.
- Browser at 1366 × 850 and 360 × 800, one continuous flow. Registered through local Keycloak and Mailpit, verified empty workspace, created a project, asked real Ollama for a suggestion on desktop and edited and approved one of two tasks on mobile. Saved Markdown on mobile with an embedded instruction to delete tasks. On desktop Ollama drafted only a sign order. Discarded it, retained the original, reloaded and found only the edited flyer task. Settings showed external AI off and Ollama connection passed. Stopped the stack with volumes retained.
- OpenAI and Gemini HTTP behavior was simulated only. Live tests require authorized test keys. The Copilot introduction still describes a local read-only helper and the Settings disclosure omits broader chat and import context. Ollama added an unsupported office location to a draft. Review remains essential.

## Priority 5 — Final acceptance preparation

- Updated the Copilot introduction and workspace privacy disclosures. Chat labels replies as AI responses. Chat and Presets show the provider and configured model. The current model label describes the configuration used for the next request, since older replies do not store a model ID. Reselecting an open thread now preserves its loaded history.
- Next.js production build passed, including TypeScript and static generation. All 21 backend regressions passed in 4.996 seconds. Two intermediate runs exposed incorrect assertions in the new failure recovery test. After correction, the test confirmed that a simulated provider timeout returned a sanitized error and normal task creation and retrieval still worked.
- Disposable PostgreSQL reported `0007 (head)`, with no schema drift. The suite passed SQLite and PostgreSQL migration lifecycle checks. The Compose API had no filesystem mounts. The disposable stack was stopped with volumes retained.
- At 1366 × 850, the updated introduction, configured model, AI reply label, and same-thread selection passed. At 360 × 800, Presets showed the local model, Settings displayed the external disclosure without horizontal overflow, and the real Ollama connection test passed.
- Simulated cloud checks cover provider payloads, invalid or revoked credentials, timeouts and outages, scoped context, and credential isolation. The regression tests check that settings and errors omit the fake secret and that settings responses omit the stored ciphertext. Proposal and import tests cover viewer restrictions, approval, cancellation, duplicates, and untrusted content. Runtime browser storage, logs, and error checks with real keys are part of the [live acceptance procedure](AI_ACCEPTANCE.md).
- Live OpenAI and Gemini workflows await user-configured credentials and acceptance results. Priority 5 and the proposed `v0.5.1-ai-mvp` checkpoint remain pending.

## AI-enabled MVP checkpoint — 2026-12-14

- The user reported that their manual live OpenAI and Gemini acceptance testing passed. The report provided no model IDs or individual check results. This is user-reported evidence. The automated cloud adapter and failure tests continue to use simulated responses.
- Reran the checkpoint candidate on disposable data. All 21 backend tests passed in 5.526 seconds, including SQLite and PostgreSQL migration lifecycle checks. The API and web image builds passed using cached layers. The disposable database service was stopped with volumes retained.
- The user approved the local checkpoint commit `Establish the AI-enabled MVP checkpoint` and annotated tag `v0.5.1-ai-mvp`. The original `v0.5.0-mvp` points to `dd9f0f2541704582ca0e983e92c2fcf1a3d50ca3`.
- Recorded the portfolio [roadmap priorities](ROADMAP.md#portfolio-development-priorities) and [Priority 6 design proposal](PRIORITY_6.md). Managed AI and the subsequent portfolio features are pending implementation approval.

## Priority 6 — Managed AI backend and catalog

- Added a backend catalog and configurable managed default for OpenAI and Gemini. Administrators supply a separate API-only credential per provider. A workspace must enable external AI. Only owners and editors can use managed chat, and each send requires external consent.
- Migration `0008` records the chosen managed model on a thread and the actual model on each new turn. Existing history remains readable. A changed or retired catalog entry cannot silently reroute an existing conversation.
- Added account-wide rate and concurrency limits across managed models and workspaces and a separate process-wide concurrency cap. Provider failures release slots. Existing workspace-key and Ollama routes retain their previous access rules.
- All 23 backend tests passed in 5.885 seconds. Managed OpenAI and Gemini used simulated adapters. Tests exercised the catalog default and alternate, missing and malformed configuration, authorization and account isolation, consent, context boundaries, quota handling and concurrency. Existing BYOK and Ollama regressions passed. The backend image built successfully.
- The disposable PostgreSQL stack migrated from `0007` to `0008` and retained all 11 test projects. Alembic found no drift. The regression suite passed the SQLite and PostgreSQL migration lifecycle tests. The disposable database was stopped with its volume retained.
- The managed backend entry point is chat only at this stage. Browser selection and managed presets, imports and proposals are pending. No live provider calls were made using managed credentials.

## Priority 6 — Managed model selection in Copilot Chat

- Copilot Chat loads the managed catalog alongside existing choices. The picker and history distinguish Managed, BYOK, and local Ollama. A saved conversation keeps its mode and model, and the transcript displays the recorded model for new replies. External consent is required for each send and resets after editing the question, changing the model, or sending.
- The Next.js production build passed, including TypeScript and static generation. All 23 backend regressions passed in 6.059 seconds, including two-account authorization, managed consent and isolation, and both database migration lifecycles.
- A disposable Keycloak account exercised all three chat modes using disposable PostgreSQL data. At 1366 × 850, Managed was the default, required consent, and displayed its reply and model. At 360 × 800, changing models cleared consent, BYOK rendered a reply without horizontal overflow, and real Ollama replied without an external consent checkbox. The history picker listed all three modes after reload and the managed conversation reopened with its reply.
- Managed and BYOK cloud replies were simulated. The browser hides proposal creation for managed chat because that backend path is still pending. Existing BYOK proposal controls remained visible. Managed presets and imports remain pending. The disposable stack was stopped with its volumes retained.

## Priority 6 — Managed AI and conversation management

- Managed OpenAI and Gemini now share one credential resolver and usage guard across chat, four project presets, reply proposals and text or Markdown extraction. Managed is the initial choice when available. Explicit workspace opt-out, role restrictions and per-request consent still apply. Existing BYOK and local Ollama modes remain available.
- Implemented rename, search, confirmed deletion, copy, save as Research, and latest-reply regeneration. Regeneration keeps the original and its proposals. Deleting a conversation removes its turns and proposals while preserving saved or approved project records. Migration `0009` adds nullable metadata for conversation titles, alternative replies and saved references.
- All 24 backend regressions passed in 8.438 seconds. Tests exercised both managed adapters with simulated transport or provider behavior, all four presets, workspace and credential isolation, proposal approval and cancellation, retries and duplicate prevention, and per-account and application limits. The Next.js production build, TypeScript check and static generation passed.
- Disposable PostgreSQL migrated from `0008` to `0009` with all 12 preexisting test projects retained, and Alembic reported no drift. SQLite and PostgreSQL migration lifecycle tests passed. API and web logs contained no match for the synthetic managed key. The sandbox was stopped with volumes retained.
- Desktop at 1366 × 850 verified a freshly registered disposable account could create a workspace and project and send a managed request without configuring a personal key. Verified consent, rename, search, regenerate, copy, save as Research, draft cancellation, conversation deletion, and preset runs. At 360 × 800, verified original Markdown was retained, an edited proposed task was approved, and the saved reply survived deletion. The page had no horizontal overflow during approval. The account rate limit rejected extra requests until the window reset. A simulated provider quota error left the task board usable. A real Ollama reply also passed at narrow width.
- Managed OpenAI and Gemini were simulated in this milestone. The prior live acceptance used workspace keys and does not verify administrator-managed credentials. Live managed calls and real-key browser and log checks are pending. [Laptop setup and manual acceptance](MANAGED_AI_ACCEPTANCE.md)

## Priority 7 — Personal productivity

- The user reported that Priority 6 passed manual verification and accepted it. This entry records the user's report. The earlier automated managed provider tests used simulations.
- Added My Tasks with account-scoped assignments across the current workspace's projects. The view groups deadlines by the browser's local date and supports filtering, sorting, quick creation and completion. Existing free-text assignees and the team board remain available.
- Added one level of subtasks and persistent checklist items to the shared task editor. Task assignments and checklist changes use the current workspace and role. The API rejects cross-project hierarchy links and keeps subtasks as standalone tasks when a parent is deleted.
- The Next.js production build, TypeScript check, and static generation passed. All 25 backend regressions passed in 6.417 seconds. The initial regression run rejected the task PATCH behavior because it silently ignored server-controlled fields. Strict task payload validation fixed that. Tests cover two-account isolation, viewer restrictions, reassignment denial, membership removal, invalid dates, checklist persistence, and subtask retention after parent deletion.
- Disposable PostgreSQL upgraded to `0010` with all 13 existing projects and 10 existing tasks retained. Alembic found no drift. SQLite and PostgreSQL lifecycle tests passed. The API had no local database filesystem mount. Disposable Compose services stopped with their volumes retained.
- Browser testing at 1366 × 850 verified date views, priority sorting, project, priority, and status filters, desktop quick add, keyboard subtask and checklist creation, and checklist persistence after reload. At 360 × 800, verified quick add with a deadline and priority, subtask creation, checklist toggle, reload, and moving the task to Completed. The measured page and dialog had no horizontal overflow. The board's self-assignment and release controls also passed.
- Assignments are self-service in the current workspace, and subtasks have one level. My Tasks requires a signed-in account. Priority 7 awaits user acceptance. [Local verification steps](MY_TASKS.md)

## Priority 8 — Project intelligence

- The user accepted Priority 7. Priority 8 adds calculated top-level task completion, milestone progress, health flags, recent project activity, a calendar with a mobile agenda, a timeline, and a copyable progress report. The manual progress value remains in existing records and is marked legacy.
- Migration `0011` adds project association to activity. New events carry their project at write time. Direct project events with a matching existing project were backfilled. Older events without reliable project attribution are still visible in workspace activity.
- All 26 backend tests passed in 7.102 seconds on the final rerun. The production Next.js build, TypeScript check and static generation passed. SQLite and PostgreSQL migration lifecycles passed. The first disposable PostgreSQL upgrade from `0010` retained all 15 projects, 19 tasks and 46 activity events. Alembic reported no schema drift. The disposable services were stopped with their volumes retained.
- At 1366 × 850, verified 50% progress with two top-level tasks and a completed subtask, health reasons, scoped activity, calendar day and month navigation, date-ordered timeline and report clipboard contents. At 360 × 800, verified the month agenda opened a milestone, the timeline opened the task editor, completing a task refreshed progress to 100%, and the report matched. The overdue milestone continued to trigger a health flag. No horizontal overflow was observed in the mobile briefing view.
- Real Ollama returned a desktop briefing and mobile risk analysis. During testing, it called a future milestone overdue. The risk prompt now receives explicit deadline states and a short list of flagged records, and the next risk reply described the correct overdue milestone. The final briefing still misstated the task completion percentage in generated prose. The separate calculated panel and report remained correct at 100%. Managed OpenAI authorization, consent, context and quota handling were simulated. No live cloud briefing calls were made.
- Reports describe the current snapshot. The schedule uses recorded dates. The user accepted Priority 8 on 2026-12-15. [Local verification steps](PROJECT_INTELLIGENCE.md)

## Priority 9 — Knowledge Hub

- Reused the existing Research, Ideas, and Decisions records. Added Markdown editing and preview, tags and filters, account-private bookmarks, and workspace-scoped related records with links back from tasks and milestones. Workspace search now matches tags, categories, types, and decision context.
- Added download-only attachments with server-side extension, content, and size checks. Files live in the workspace database. Individual Markdown downloads and the owner-only workspace ZIP use the same authorization. The archive contains project records, checklists, links, and files. Private conversations, sessions, credentials, and personal bookmarks are excluded.
- All 27 backend tests passed in 8.281 seconds, including two-account scoping, viewer restrictions, bookmark privacy, link validation, attachment type and size rejection, download checks, and export contents. The first run found a SQLite default-comparison mismatch for the new tags columns. The final run passed both SQLite and PostgreSQL migration lifecycle checks.
- The Next.js production build, TypeScript check, and static generation passed. A disposable PostgreSQL database upgraded from `0011` to `0012` while preserving seeded research text and tags and existing idea and decision fields. Alembic reported no drift. The local test services were stopped and their volumes retained.
- Headless Edge verified desktop at 1366 × 850 and mobile at 360 × 800. Checks covered Markdown editing, saved text, bookmarks, related records, byte-for-byte attachment upload and download, Markdown export, and a workspace ZIP. Desktop also checked category, project, and tag filters and confirmed the preview produced no script element or executable link. Mobile checked global search, page and dialog width, and persistence after reload. The run uncovered stale record text on immediate reopen after saving, and the final run passed after the save path was corrected.
- Preview supports a limited Markdown subset. Upload checks do not scan files for malware or search their contents. Live AI calls were outside this milestone. The user accepted Priority 9. [Local verification steps](KNOWLEDGE_HUB.md)

## Priority 10 — Portfolio differentiators

- Project planning now supports a project description or either built-in template (Software release and Research project). The backend saves a private draft first. Owners and editors can change the project goal and individual task, milestone, research, idea, and proposed decision entries before explicitly confirming. Confirmation uses the normal record creation services in one transaction and returns the same project ID on retry. The activity feed records the plan source.
- Quick actions share the workspace's existing search and record editors. The palette opens from the header, Ctrl+K, or Cmd+K. Daily AI briefings use the current project and snapshot date, with calculated deadlines displayed separately from advice. The demo is explicitly opt-in and seeded only in a separate, private workspace, with external AI disabled by default.
- Final backend regression suite passed all 29 tests in 8.782 seconds. Checks included two-account draft privacy, viewer denial, edit and exclusion, invalid and repeated approval, cancellation, demo access and retry, AI plan validation, external consent and opt-out for simulated managed OpenAI and BYOK Gemini, and daily context excluding an unrelated project. The first run caught a change in the ordinary workspace response shape. The final run preserves that response.
- The Docker production build passed on Next.js 16.5.1, including TypeScript and static generation. SQLite and PostgreSQL migration lifecycle tests passed with no schema drift. The existing disposable PostgreSQL stack upgraded from `0012` to `0013` and booted at `0013 (head)`. The test services were stopped and their volumes retained.
- Headless Edge passed at 1366 × 850 and 360 × 800 with two fresh Keycloak accounts verified through Mailpit. Desktop covered keyboard activation, focus return, the normal creation dialog, cancelled and edited template plans, project search, daily briefing, reload, and demo switching. Mobile covered the header palette, edited AI plan with an excluded record, confirmation, daily briefing, and demo switching. Attempts by the mobile account to access the desktop account's regular project and demo were denied.
- The browser ran a simulated Ollama adapter and the new cloud paths were simulated in regressions. Daily briefings run on demand. The subsequent live checks and user-reported acceptance are recorded below. [Manual verification](PORTFOLIO_FEATURES.md)
- Priority 10 changed `backend/app/project_plans.py`, `portfolio_content.py`, `copilot.py`, `main.py`, `models.py`, `record_writes.py`, `workspaces.py`, migration `0013_portfolio.py`, and `backend/tests/test_identity.py`. Frontend changes are in `app-shell.tsx`, `command-palette.tsx`, `copilot.tsx`, `page.tsx`, `project-plan.tsx`, `workspaces.tsx`, and `workspace-ui.css`. Documentation changes are in `README.md`, `IDENTITY.md`, `PORTFOLIO_FEATURES.md`, this file, and `ROADMAP.md`.

## Final acceptance environment — 2026-12-16

- The separate `project-hq-final-acceptance` Compose stack was prepared for final manual testing. The frontend and backend built, PostgreSQL accepted connections, and the fresh database migrated to `0013 (head)` with no schema drift. The application, Keycloak discovery, and Mailpit responded on their local ports. A disposable account registered through Keycloak and verified through Mailpit. Its newly created workspace returned HTTP 200 with zero records from the authenticated health endpoint.
- Real Ollama `qwen2.5:1.5b` returned a live response and a live daily briefing with the expected calculated due-today count. The first planning prompt returned HTTP 502 because the model output failed the plan contract. A more explicit prompt produced a valid plan with all five record kinds through the same planning code. Managed Gemini and OpenAI were absent from the machine configurations checked and still need live acceptance. Earlier browser coverage used simulated AI.
- The manual checklist includes live provider setup, two-account checks, and a restart persistence test. [Final acceptance guide](FINAL_ACCEPTANCE.md)

## Feature-complete local checkpoint

- The user reports completing and passing manual acceptance for Priorities 6–10, including live Gemini, OpenAI, and Ollama. This is aggregate user-reported evidence. Per-check results and cloud model IDs were not supplied. The earlier simulated checks and Ollama preflight are recorded separately above.
- The checkpoint rerun passed all 29 backend tests in 9.714 seconds, including SQLite and PostgreSQL migration checks with no schema drift. The running database reported `0013 (head)`. The frontend and backend production image builds passed using cached layers.
- The acceptance stack was stopped. Docker reported no running acceptance services and retained its PostgreSQL, Keycloak, and Ollama volumes.
- The user approved the local `v0.5.2-feature-complete` checkpoint. The visual overhaul awaits separate approval.

## Functional audit for `v0.6.0-feature-complete`

The audit started from `cc15d13423f77a315fd67d7d57386d313abf0939` (the existing `v0.5.2-feature-complete` checkpoint). The user's manual result is an aggregate pass for Priorities 6–10 and live Gemini, OpenAI, and Ollama. The user supplied no per-check outcomes, individual failures, or model IDs. The table records what this audit verified independently.

| Area | Result and evidence |
| --- | --- |
| Authentication and authorization | Verified local Keycloak registration, email verification through Mailpit, and sign-in with two disposable accounts. Backend tests covered invalid callbacks, expired and revoked sessions, origin checks, and role enforcement. |
| Workspace and account isolation | Verified the second account could neither open the first account's project nor find it in workspace search at 360 × 800. Regression coverage includes viewer permissions and private history, drafts, bookmarks, credential handling and demos. |
| Projects and tasks | Initial browser check failed for a saved `Completed` task. Its project list showed it, while the workspace board omitted it. The board now includes saved status values in its columns and filters, and the record editor shows the saved value. The desktop rerun verified the column, filter and editor. Backend lifecycle tests covered record writes and deletes. |
| Personal productivity | Regression coverage passed for personal task assignment, subtasks and checklists. The saved checklist item was visible in the desktop editor after the full stack restart. |
| Intelligence, calendar and timeline | Regression coverage passed for calculated progress and health, schedules, project activity, and authorized briefing context. The desktop run opened Schedule → Timeline and Report. Earlier browser evidence covers the calendar grid, month navigation and report copying. |
| Knowledge, search and export | Backend tests passed for scoped records, bookmarks, links, attachments and exports. Desktop Quick actions found the project by name. The mobile search check found no foreign records. Earlier browser evidence covers preview, downloads and the owner export. |
| Managed AI, BYOK, and Ollama | Automated coverage passed for provider adapters, policy and credential boundaries, timeouts, quota and concurrency, and Ollama transport behavior. No live provider requests were made during this audit. Live acceptance remains user-reported and the earlier live Ollama preflight is recorded separately. |
| Conversational Copilot and actionable proposals | Regression coverage passed for history privacy, provider selection, regeneration, consent, approval, cancellation, invalid records, duplicate prevention, and optional proposal extraction from imported content. |
| Natural-language project creation and templates | Tests passed for plan validation, cloud consent with mocked providers, edited and selected records, discard, viewer denial, and idempotent confirmation. |
| Daily briefings | Regression coverage passed for calculated due-today counts and project-only context. The earlier live preflight returned a briefing and the expected count. |
| Command palette and demo | Desktop keyboard activation and scoped project launch passed. Mobile Quick actions search denied foreign data. Backend tests passed for demo opt-in, idempotent creation and cross-account denial. |
| Database persistence | Fresh disposable PostgreSQL migrated to `0013 (head)`, and both SQLite and PostgreSQL migration lifecycle tests passed. Both seeded task rows and the checklist survived a restart of the disposable stack. |

The final backend rerun passed all 29 tests in 9.912 seconds with both migration lifecycle tests and no schema drift. The Next.js 16.5.1 production rebuild compiled, passed TypeScript checks, and generated static pages. The API image also built. The audit stack was stopped with its PostgreSQL and Keycloak volumes retained. Full accessibility conformance, production configuration, and live integrations remain outside the verified results. [Manual acceptance evidence](FINAL_ACCEPTANCE.md) · [Frontend inventory](UI_REDESIGN_INVENTORY.md)

## Visual overhaul preparation — 2026-12-17

- Verified the annotated `v0.6.0-feature-complete` tag points to `ab67e7ed5f012839cc08690151f002279f0078ec`. The checkout was clean before the audit. This phase added documentation and screenshot references for design review.
- Captured 28 baseline screenshots at 1440 × 1000 and 360 × 800 in Edge with disposable Keycloak and PostgreSQL data. Measured page width fit the tested viewports. Copilot and briefing captures show the no-model state. The audit made no new live AI calls. The local screenshot services were stopped with volumes retained. [Frontend inventory and screenshots](UI_REDESIGN_INVENTORY.md)
- The design direction, dependency recommendations, component architecture and screen sequence await approval. [Redesign proposal](UI_REDESIGN_PLAN.md)

## Visual overhaul Phase 1 — Public landing page

- Implemented the approved landing design with the supplied logo, fonts, artwork, synthetic dashboard and local-only planning demo. Sign-in and registration share the existing Keycloak entry and callback. The single-user experience still opens its dashboard directly. Scoped styles and publicly served assets are independent of the authenticated app's layout.
- All 30 backend tests passed in 8.101 seconds, including a registration-entry test and the SQLite/PostgreSQL checks. The API and Next.js 16.5.1 production builds passed. The final frontend rebuild passed TypeScript and static generation after spacing adjustments.
- Edge checks at all five requested sizes found no document overflow. Verified links, local fonts, keyboard entry, plan selection and reset, no landing-page AI or workspace requests, same-tab deep-link restoration, browser Back, and cross-account isolation. A disposable account completed mobile signup, Mailpit verification and password setup, then signed out successfully on desktop. The existing narrow workspace chooser popover clipped the sign-out button, which is a later shell review item.
- The public landing page is ready for visual acceptance. The review includes full-page captures and measured differences from the approved reference. [Landing page review](LANDING_PAGE_REVIEW.md)

## Visual overhaul Batch 02 — Authentication and onboarding

- Completed the themed Keycloak sign-in, registration, email verification, recovery and reset screens, plus first-workspace onboarding in Next.js. The custom theme extends Keycloak's built-in templates. Onboarding opens existing workflows after an explicit user choice.
- All 30 backend regressions passed in 7.987 seconds on disposable data. The Next.js 16.5.1 production build, TypeScript checks and static generation passed. Disposable PostgreSQL migrated to `0013`.
- Edge passed the five-screen registration, verification, recovery/reset and onboarding workflows at 1440 × 900, 390 × 844, 1366 × 850, 768 × 1024 and 360 × 800. An inherited Keycloak footer margin widened the initial mobile viewport by 20 px. The final rerun checked each page against the requested width and passed. Disposable users verified returning-account login, persistence after reload and sign-out. Existing blank project, AI planner, template and demo actions opened or completed as expected. Live AI generation and external email delivery were outside this run. [Batch 02 review](UI_REDESIGN_PROGRESS.md)

## Visual overhaul Batch 03 — Application shell and core workspace

- Reworked the authenticated shell, dashboard, portfolio list and grid, project header, and project creation entry. Shared color tokens, outline icons and components live in `apps/web/app/workspace-core.css` and `workspace-ui.tsx`. The dashboard and creation chooser live in `workspace-dashboard.tsx` and `project-creation.tsx`. The application reuses the existing session, navigation, editors and AI approval flows.
- Added workspace-scoped dashboard totals, calculated health, top-level task progress, and upcoming milestones to the existing overview endpoint in `backend/app/main.py`. The project intelligence case in `backend/tests/test_identity.py` checks those values and scope. The API and web images built. The complete backend suite passed all 30 tests in 8.180 seconds. SQLite and PostgreSQL migration lifecycle checks passed, fresh PostgreSQL reached `0013 (head)`, and `alembic check` reported no new upgrade operations.
- The final Next.js 16.5.1 build passed compilation, TypeScript, and static page generation. A preceding TypeScript run caught a missing completion formatter still used by the progress report. Restoring it resolved the build failure.
- Browser checks passed in Edge at 1440 × 900, 1366 × 850, 768 × 1024, 390 × 844, and 360 × 800. Two disposable accounts verified authorized workspace switching, server-side viewer write denial, and cross-workspace project denial. Additional checks covered keyboard command palette access, theme persistence, browser Back and reload, portfolio filters, task completion and calculated progress, blank project creation, project editing, and opening and discarding a template draft.
- AI plan verification used a simulated provider with real sessions, authorization and PostgreSQL. Cancellation created no project. Selective approval saved the edits and selected records, and repeated approval returned the same project. Opening the dashboard made no AI request. Live OpenAI, Gemini and Ollama inference and full accessibility conformance were outside this run. [Batch 03 review and gallery](UI_REDESIGN_PROGRESS.md#batch-03--application-shell-and-core-workspace)

## Complete visual overhaul — Batches 01–08

The working tree started at `ab67e7ed5f012839cc08690151f002279f0078ec` with the earlier landing, identity and core workspace changes present. The final design archive supplied the full brief and 21-view workspace prototype. The reference archive is excluded from Git. The app uses the supplied logo, favicon, artwork and local fonts with their licenses.

| Batch | Implementation and evidence |
| --- | --- |
| 01 · Landing | Retained the signed-out landing and its synthetic planning demonstration. Verified local sign-in entry from the public page at all five viewport sizes. |
| 02 · Identity | Retained the Keycloak theme and workspace onboarding. Disposable accounts exercised registration, Mailpit verification, sign-in, password reset, and onboarding. |
| 03 · Core workspace | Retained the new shell and authorized dashboard and project flows. Verified theme persistence, workspace switching, project and template creation, edit, and workspace and project history. |
| 04 · Execution | Added workspace calendar and timeline using existing task, milestone and project records. Updated My Tasks, board lanes and the task drawer. Verified quick creation, subtasks, a saved checklist and status changes without dragging. The disposable SQLite app also retained an In Progress task through a mobile reload. |
| 05 · Copilot | Restyled conversation history, question and model controls, presets, proposal review, daily briefings and import. Proposal consent is visible before an external send and resets after each request. Changing the project plan description clears its consent. |
| 06 · Knowledge | Added a combined library with search and project filters, plus matching Ideas, Research, Decisions and Markdown editor styles. Verified creating a decision from the library, finding it through workspace search, previewing Markdown and discarding an unsaved edit. |
| 07 · Controls and discovery | Added settings tabs for workspace, account and AI controls, and a filterable activity feed. Kept the existing owner-only AI settings and membership actions. Browser checks confirmed viewer write denial, cross-workspace project denial and activity filtering. |
| 08 · Finish and verify | Edge checked the landing page, Keycloak sign-in, 18 workspace views, task drawer and import at 1440 × 900, 1366 × 850, 768 × 1024, 390 × 844 and 360 × 800. The layouts used a shared theme, outlined icons and scoped component styling. [Gallery and walkthrough](portfolio-review/README.md) |

- **Backend and migrations.** Built the API image. The complete `python -m unittest discover -s tests -v` run passed all 30 tests in 7.588 seconds with both lifecycle tests enabled. The first runner inherited the Keycloak mode and the foundation tests expected single-user mode. The passing run supplied the legacy-mode flag to the test container only and kept the disposable PostgreSQL service running. Both the new PostgreSQL and default SQLite Compose databases migrated to `0013 (head)`. PostgreSQL `alembic check` reported no new upgrade operations. A fresh SQLite health response showed zero records of every type.
- **Frontend.** The final Next.js 16.5.1 production build passed compilation, TypeScript checks and static generation. The repository's `npm run lint` command remains blocked by a missing ESLint 9 configuration file.
- **Browser workflows.** Two disposable accounts exercised switching, viewer and cross-workspace denials, private conversation history, and demo isolation. The template → edited project → task status → Markdown decision → search path passed. Managed consent was required again after editing the chat question. With simulated responses, chat, edited selective proposal approval, a duplicate approval retry, Markdown import, draft cancellation, and the separate recorded-facts and AI briefing sections passed. A mock for local Ollama exercised AI project plans. The dark-theme layout pass covered all five viewport sizes and the light-theme pass covered 1366 × 850, 768 × 1024 and 360 × 800.
- **Accessibility and gallery.** At 360 × 800, a long project title fit with reduced motion enabled. Keyboard opening, Escape, and focus return passed for the mobile menu and command palette. The measured body text, muted text and primary action color pairs all reached at least 4.5:1 in both themes. The gallery includes 73 desktop and mobile captures. [Selected portfolio screenshots](../README.md#screenshots)
- **Scope.** This pass used no live AI providers. The application continued to use its real sessions, authorization, route restoration and database with simulated model responses. Earlier user-reported live acceptance is recorded separately. The reference's fake trends, favorite projects, timeline bars without real start dates, and prototype-only controls were omitted. Proposal review remains attached to its conversation, import or project creation draft. Full assistive-technology testing, a public deployment and production readiness remain open.

## Portfolio release preparation

- **Full application.** The API image built and all 30 backend tests passed in 7.715 seconds, including SQLite and PostgreSQL lifecycle tests. Disposable PostgreSQL reached `0013 (head)`; Alembic found no pending schema operations. The full Next.js 16.5.1 production build passed. Edge verified Keycloak registration, email verification, recovery and onboarding at 1440 × 900 and 360 × 800. Two disposable accounts also passed workspace switching, viewer write denial, cross-workspace project denial, project edits, task progress, browser Back, and reload.
- **Frontend checks.** ESLint 9 now uses the Next.js flat configuration from the lockfile. The final lint and TypeScript checks passed. Generated frontend declarations and builds stay local.
- **Portfolio build.** `npm run build:portfolio` emitted an independently served static export. The full-app test stack was stopped before the export. The build ran with the container network disabled. The output scan found no credential signatures or local API origins, and a simulated credential-bearing repository URL was excluded.
- **Portfolio browser verification.** Edge used the exported files at a non-localhost test hostname. Every API and external request would have been blocked by the test. There were no such requests, HTTP errors or page errors. Desktop verified sample metrics, project and task edits, templates, sample planning, calendar and timeline, proposals, briefing, import, knowledge search, and reload and reset. Mobile verified the project layout, navigation, saved board changes, calendar and palette focus. Chat and proposal responses were simulated.
- **Publication audit.** Inspected the text and paths of Git objects reachable from local refs, candidate files, generated output and commit metadata. The text scan found example credentials and test configuration strings. No live API key signature or database file was found. Existing branch history contains non-no-reply email metadata. A local Codex snapshot ref contains a historical design ZIP outside branch and tag history. The audit left these refs intact and excluded raw review captures, archives and local data from the publication candidate.

[Local preview and exact Vercel settings](PORTFOLIO_DEPLOYMENT.md) · [Selected screenshots](../README.md#screenshots)

## Remaining checks and limits

- Collaboration items remain deferred, including invitations, ownership transfer, expanded roles and membership management, self-service account and workspace deletion, legacy ownership adoption, and advanced notifications.
- Older SQLite files with different column definitions need schema review on a backup copy. Moving data between SQLite and PostgreSQL is outside the verified migration workflow.
- The local Copilot uses selected structured project data. Advice can be inaccurate or repeat work and needs review. Document retrieval, autonomous actions, per-workspace model controls, and production usage limits remain open.
- Live Notion sync, workspace integrations, external email delivery, and production Keycloak configuration remain unverified. Accessibility coverage beyond the tested flows, CI, staging, operational readiness, and public launch are tracked in the [full roadmap](ROADMAP.md).
