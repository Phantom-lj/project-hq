# Project HQ product roadmap

## v0.4.1 — Clean foundation
- [x] Preserve original archive and remove bundled personal database and seeds
- [x] Exclude secrets and build artifacts
- [x] Add first-project and empty-task states
- [x] Backend lifecycle regression test and safe project deletion
- [x] Update setup and status documentation
- [ ] Docker startup with the default SQLite volume
- [ ] Modularize frontend and backend

## v0.5 — Multi-user foundation
- [x] v0.5.0 database foundation. PostgreSQL and SQLite, Alembic initialization, validated SQLite adoption, empty installs, and CRUD regression tests
- [x] Clean frontend dependency installation, Next.js production build, and browser create, edit, and reload verification on v0.5.0
- [x] Patch the frontend dependencies and validate create and update payloads against PostgreSQL column limits on v0.5.0
- [x] Verify Docker Compose with PostgreSQL, including fresh migrations, empty dashboard, and data persistence after container recreation
- [x] Local identity and sessions with self-hosted Keycloak, verified email, password recovery, and server-side session revocation
- [x] Workspace selection, memberships, roles, and server-side tenant isolation with regression tests
- [ ] Email invitations, ownership transfer, and account and workspace deletion

## v0.6 — Core product
- [ ] Onboarding, project/task lifecycle, assignments, dependencies, milestones, knowledge, comments, notifications, search, templates, import/export, accessibility

## v0.7 — Knowledge and integrations
- [ ] Secure uploads, document processing/storage, workspace-specific Notion and Drive, sync conflict handling and jobs

## v0.8 — AI Copilot
- [ ] LLM abstraction, embeddings/retrieval, citations, scoped memory, approvals, usage limits, prompt injection defenses

## v0.9 — Production hardening
- [ ] Automated tests, CI/CD, security audit, rate limits, backups, monitoring, staging, privacy and deletion workflows

## v1.0 — Launch
- [ ] Branding, documentation, optional demo, external beta, production deployment, support, optional billing
