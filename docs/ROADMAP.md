# Project HQ launch checklist

**Current direction is a portfolio-ready AI project and knowledge workspace** for placements and internships. Prioritize functional depth and a polished demonstration. Enterprise infrastructure, billing, and advanced collaboration remain in the full backlog below.

The five local MVP sprints and the desktop and narrow-screen task flow checks passed. The manual guide covers the optional AI setup as a separate test. The full product backlog and release gates below remain open. [MVP checklist](../FAST_TRACK_MVP.md) · [Manual test guide](MANUAL_TESTING.md)

At each milestone, record the tests that ran, the results, and any remaining gaps in [BUILD_STATUS.md](BUILD_STATUS.md). Check off work when its exit criterion has been demonstrated. Review the results before approving the next milestone.

## Portfolio development priorities

- **Priority 5 — AI-enabled MVP checkpoint.** Local verification passed. The user reports live OpenAI and Gemini acceptance passed and approved the local `v0.5.1-ai-mvp` checkpoint.
- **Priority 6 — Frictionless AI and Copilot.** Implemented managed models across chat, presets, imports, and record proposals, with shared usage limits and conversation management. Local checks passed and the user reports that manual verification passed. [Setup and live acceptance](MANAGED_AI_ACCEPTANCE.md) · [Build evidence](BUILD_STATUS.md#priority-6--managed-ai-and-conversation-management)
- **Priority 7 — Personal productivity.** Implemented My Tasks, deadline views, filters, sorting, quick creation, subtasks, and checklists. Local regression and browser verification passed. The user accepted Priority 7. [Manual verification](MY_TASKS.md) · [Build evidence](BUILD_STATUS.md#priority-7--personal-productivity)
- **Priority 8 — Project intelligence.** Implemented calculated progress and health, milestone progress, recent project activity, calendar and timeline, a copyable progress report, and project briefings and risk analysis. Local verification passed and the user accepted the milestone. [Manual verification](PROJECT_INTELLIGENCE.md) · [Build evidence](BUILD_STATUS.md#priority-8--project-intelligence)
- **Priority 9 — Knowledge Hub.** Implemented the Research, Decisions, and Ideas libraries with Markdown preview, tags and filters, bookmarks, related records, restricted attachments, workspace search, and exports. Local verification passed and the user accepted the milestone. [Manual verification](KNOWLEDGE_HUB.md) · [Build evidence](BUILD_STATUS.md#priority-9--knowledge-hub)
- **Priority 10 — Portfolio differentiators.** Implemented natural-language planning with explicit approval, editable project templates, quick actions for navigation and record creation, on-demand daily AI briefings, and an opt-in private demo workspace. The user reports that final manual acceptance for Priorities 6–10 passed, including live Gemini, OpenAI, and Ollama. [Manual verification](FINAL_ACCEPTANCE.md) · [Build evidence](BUILD_STATUS.md)

The approved local functional checkpoint is `v0.6.0-feature-complete`. The earlier `v0.5.2-feature-complete` checkpoint remains available. The frontend audit and baseline screenshots document the starting point for the visual overhaul. [UI inventory and screenshots](UI_REDESIGN_INVENTORY.md) · [Redesign proposal](UI_REDESIGN_PLAN.md)

The public landing page's initial desktop design is approved. The five-screen authentication and onboarding batch is ready for visual acceptance. [Landing page review](LANDING_PAGE_REVIEW.md) · [Batch 02 gallery and results](UI_REDESIGN_PROGRESS.md)

Visual overhaul Batches 01–08 are implemented for local portfolio review. The full product backlog and production launch gates remain open. [Portfolio gallery and walkthrough](portfolio-review/README.md) · [Verification](BUILD_STATUS.md#complete-visual-overhaul--batches-0108)

The static portfolio demo and publication checkpoint are prepared locally. Public repository publication and Vercel deployment remain pending. [Portfolio deployment](PORTFOLIO_DEPLOYMENT.md)

After functional development, plan the visual overhaul with separate design guidance. Scope includes branding and logo, public landing page, customized authentication, design system, dashboard and project screens, Copilot, responsive layouts, and an interactive recruiter demonstration workspace.

## v0.4.1 — Clean foundation

- [x] Preserve the original archive, remove bundled personal data and seeds, and exclude secrets and generated files from Git.
- [x] Add empty states, test the core record lifecycle, and protect projects with linked records from accidental deletion.

## v0.5 — Multi-user foundation and collaboration

- [x] Add PostgreSQL, versioned Alembic migrations, empty installs, and validated adoption of compatible legacy SQLite files.
- [x] Build the patched frontend and verify fresh PostgreSQL startup and persistence after Docker Compose container recreation.
- [x] Verify local Keycloak sign-in, email verification, password recovery, and session revocation.
- [x] Add workspaces, owner/editor/viewer roles, and server-side isolation. Verify two accounts cannot access each other's data without membership.
- [ ] Add email invitations with expiration, one-time acceptance, cancellation, and a check that the signed-in account matches the intended recipient.
- [ ] Add ownership transfer and protect the last owner. Verify that removing a member or changing their role takes effect on the next request.
- [ ] Add account and workspace deletion with clear confirmation, ownership handover where required, and tests for what data is removed or retained.
- [ ] Decide how supported legacy records will be assigned to a workspace. Verify the chosen workflow on a backup copy with explicit owner selection.
- [x] Verify fresh startup and persistence with the default SQLite Compose volume.

**Exit criterion.** Two disposable accounts can invite, join, collaborate, hand over ownership, and leave or remove a workspace. Tests cover expired invitations, unauthorized access, removed memberships, and safe deletion. [Phase 05 details](../PHASE_05.md)

## v0.6 — Core product

The MVP covers project completion, task status changes without dragging, basic knowledge records, scoped search, and the local workspace journey. The open items below include broader workflow coverage, collaboration, accessibility, and import and export. [Core task flow evidence](BUILD_STATUS.md#core-task-flow-follow-up-2026-12-10)

- [x] Build onboarding from a fresh account through the first workspace, project, and assigned task. Keep new installations empty by default.
- [ ] Complete everyday project and task flows, including lifecycle states, assignees, milestones, due dates, and dependency validation.
- [ ] Complete knowledge and collaboration flows for research, decisions, comments, notifications, and scoped search.
- [ ] Add generic templates and workspace-scoped import and export. Validate inputs and make import failures recoverable without duplicate records.
- [ ] Verify keyboard access, labels, contrast, responsive layouts, and clear loading, empty, and error states across the main flows.
- [ ] Split large frontend and backend modules where it makes these workflows easier to test and maintain.

**Exit criterion.** A new team in an unrelated domain can set up a workspace, run a project, find a decision, and export its records. Another workspace remains isolated throughout.

## v0.7 — Knowledge and integrations

- [ ] Add workspace-scoped uploads and downloads, file validation, storage limits, and deletion of stored files and derived content.
- [ ] Process and index documents through background jobs. Verify retry, cancellation, and duplicate handling.
- [ ] Add workspace-specific Notion and Drive connections and credential storage. Verify that only an authorized member can connect, disconnect, or sync.
- [ ] Verify live sync with disposable external data, including conflicts, retries, and revoked credentials. Keep each integration optional.

**Exit criterion.** Two workspaces can process and search their own documents and use separate integration accounts. A failed or retried job neither duplicates published records nor crosses a workspace boundary.

## v0.8 — AI Copilot

The local MVP ships read-only project advice from structured records. The full Copilot requirements below remain open. [Local Copilot](COPILOT.md)

- [ ] Add a configurable model provider with per-workspace controls, timeouts, usage limits, and clear behavior when AI is disabled.
- [ ] Retrieve workspace-authorized records and document excerpts. Show citations that an authorized user can open and verify.
- [ ] Scope embeddings, conversation history, cached results, and any memory to the workspace. Propagate deletion to derived data.
- [ ] Require explicit approval for actions that change records or send data to integrations. Test adversarial documents and unauthorized retrieval.

**Exit criterion.** The assistant answers from authorized data, cites its sources, and handles missing evidence. Tests demonstrate that read-only users, hostile content, and requests for another workspace cannot bypass the permission checks.

## v0.9 — Production readiness

- [ ] Run backend, frontend, browser, migration, and two-account isolation tests automatically in CI using disposable data.
- [ ] Verify a staging setup with production-style PostgreSQL, Keycloak, HTTPS, mail delivery, secrets, and restricted network access.
- [ ] Review dependencies and authorization across direct record requests, uploads, jobs, search, AI, integrations, and administrator actions. Resolve launch-blocking findings.
- [ ] Exercise backup and restore, migration rehearsal, rollback, rate limits, and recovery from degraded dependencies.
- [ ] Set up operational monitoring, alerts, support ownership, and an incident response procedure. Verify that logs exclude credentials and private content.
- [ ] Publish accurate user-facing privacy, retention, export, and deletion documentation. Verify the actual behavior in staging.

**Exit criterion.** A clean staging install and a staging upgrade both pass. A restore has been demonstrated, the release has no open security or data-loss blockers, and the team can respond to an outage.

## v1.0 — Launch

- [ ] Run a controlled beta with representative teams. Triage feedback and fix onboarding, data integrity, and usability blockers.
- [ ] Finish the product documentation, release notes, support entry point, and launch materials. Keep any demo data opt-in.
- [ ] Decide whether billing belongs in the initial release. Test billing and cancellation if included.
- [ ] Review staging evidence, beta results, known limitations, and the rollback plan. Record explicit approval before deploying publicly.
- [ ] After approved launch, run production smoke tests and confirm that monitoring, backups, and the support workflow are active.

**Completion criterion.** An approved release is available to its intended users, the core product works from onboarding through project completion and export, and operational checks and support ownership are documented. Additional integrations and enhancements can follow as separate milestones.
