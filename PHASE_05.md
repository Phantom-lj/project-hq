# v0.5 multi-user foundation — implementation plan

v0.5.0 includes the database, identity, and workspace authorization milestones. See [build status](docs/BUILD_STATUS.md) for verification evidence.

## 0. Baseline verification
- [x] Confirm clean Git baseline and ignored local environment, SQLite database, and generated dependencies.
- [x] Run the original backend regression before making changes.
- [x] Run the baseline frontend production build and fix its TypeScript error in this milestone.
- [x] Exercise browser project and task behavior on the milestone build against a disposable database.

## 1. Database foundation (first implementation milestone)
- [x] Support PostgreSQL through Psycopg and retain SQLite for local use and tests.
- [x] Create revision `0001` and require an explicit migration before API startup.
- [x] Validate and adopt the existing SQLite schema on a backup copy.
- [x] Verify empty installations, repeat upgrades, schema consistency, and CRUD on SQLite and PostgreSQL.
- [x] Document local setup, Compose setup, and rollback.
- [x] Verify Docker Compose with the PostgreSQL override, including clean startup and persistence after container recreation.
- [ ] Verify Docker startup with the default SQLite volume.

## 2. Identity and sessions
- [x] User approved self-hosted Keycloak.
- [x] Add local registration, email verification, sign-in, sign-out, password recovery, and expiring Project HQ sessions.
- [x] Verify disposable accounts in the Keycloak and Mailpit Compose sandbox with separate PostgreSQL storage.
- [x] Test invalid callbacks, expired sessions, sign-out, and server-side denial of project-data routes in identity mode.

## 3. Workspaces and authorization
- [x] Create workspaces and memberships with owner, editor, and viewer roles.
- [x] Enforce membership and role on project data, overview, search, activity, health counts, and local AI. Block Notion in workspace mode.
- [x] Verify isolation, rejected cross-workspace links, and membership revocation with two disposable accounts.
- [x] Preserve existing records as unassigned and guard against a downgrade that would expose workspace rows.

## 4. Collaboration and release gate
Email invitations, ownership transfer, account and workspace deletion, broader end-to-end tests, and release readiness. Keep the app local until security and operational readiness gates pass.
