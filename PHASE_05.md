# v0.5 multi-user foundation — implementation plan

Baseline: user reports frontend/backend running; health screenshot confirms v0.4.1 and zero projects/tasks/ideas. Production build, Docker and browser CRUD are not yet verified. No v0.5 implementation has been completed.

## 0. Baseline verification
Run existing backend tests, npm production build, and browser CRUD if available. Record actual results. Inspect Git status and ignore rules; preserve original data. Do not proceed through failing regression tests without addressing or documenting them.

## 1. Database foundation (first implementation milestone)
Inspect models, database initialization, requirements and Docker configuration. Propose PostgreSQL + psycopg and Alembic setup, keeping SQLite for isolated tests if compatible. Establish explicit initial migration and fresh PostgreSQL setup; do not silently stamp or destroy existing databases. Replace production startup schema mutation with explicit migration workflow. Test fresh migration, repeat upgrade, and CRUD regression on PostgreSQL. Document setup and rollback. Stop and report before authentication.

## 2. Identity and sessions
Choose established authentication approach with user approval. Implement registration, login, logout, secure sessions, password recovery and verification as applicable. Add security tests and UI. Do not expose publicly.

## 3. Workspaces and authorization
Add workspace/membership models and roles. Scope all records and every endpoint including overview, search, activity, health counts, AI and Notion. Validate relationships within tenant; enforce authorization server-side. Disable unsafe integrations until scoped. Test two independent users and direct-ID attacks, role restrictions and cross-tenant writes. Design safe migration for existing records with explicit ownership.

## 4. Collaboration and release gate
Workspace switching, invitations, account/workspace deletion, role management, end-to-end tests, documentation. No public deployment until security and operational readiness gates pass.
