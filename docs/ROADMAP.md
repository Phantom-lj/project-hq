# Project HQ product roadmap

## v0.4.1 — Clean foundation (in progress)
- [x] Preserve original archive and remove bundled personal database and seeds
- [x] Exclude secrets and build artifacts
- [x] Add first-project and empty-task states
- [x] Backend lifecycle regression test and safe project deletion
- [x] Update setup and status documentation
- [ ] Clean frontend dependency installation, production build and browser CRUD tests
- [ ] Docker startup verification
- [ ] Modularize frontend and backend

## v0.5 — Multi-user foundation
- [ ] PostgreSQL and Alembic; authentication, sessions, account recovery
- [ ] Workspaces, memberships, invitations, roles, tenant isolation and authorization tests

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
