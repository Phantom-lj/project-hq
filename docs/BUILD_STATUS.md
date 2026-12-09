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

## Remaining checks and limits

- Startup with the default Compose SQLite volume remains unverified.
- Live Notion sync remains unverified.
- Older SQLite files with different column definitions need schema review on a backup copy. Transferring rows between SQLite and PostgreSQL is outside this milestone.
- The app remains local-only. Production Keycloak configuration, external email delivery, and workspace-scoped Notion sync remain outside the verified sandbox.
