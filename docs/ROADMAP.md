# Project HQ roadmap

The [hosted portfolio showcase](https://project-hq-nu.vercel.app/) is live. The complete application is supported for local use. Hosted simulation and production readiness for the signed-in application are separate milestones.

## Delivered

- Local project and task lifecycle, My Tasks, checklists, dependencies, milestones, schedules, and calculated progress and health.
- SQLite and PostgreSQL migrations, local Keycloak sign-in, and verified owner, editor, and viewer workspace boundaries.
- Markdown knowledge records, scoped search and exports, bookmarks, related records, and restricted attachments.
- Configurable managed or workspace-key providers and local Ollama, with external consent and explicit approval for drafted changes.
- Project templates, daily briefings, private opt-in workspaces, and a responsive interface. The static showcase has its own synthetic data and simulator.
- Historical checkpoints include `v0.5.0-mvp`, `v0.5.1-ai-mvp`, and `v0.6.0-feature-complete`. [Acceptance evidence](TESTING.md)

## Next priorities

| Area | Open work and evidence needed |
| --- | --- |
| Collaboration | Email invitations with one-time acceptance and expiry, ownership transfer, last-owner protections, and safe account/workspace removal. Verify each flow with separate accounts. |
| Legacy ownership | Define a migration path for assigning unowned records to a workspace. Test on backup copies with explicit owner selection. |
| Everyday workflows | Expand keyboard and assistive-technology coverage, bulk import recovery and deduplication, comments, notifications, and task and knowledge workflow tests. |
| Integrations | Workspace-specific Notion and Drive credentials, background jobs, cancellation and retry, data retention and deletion, and live conflict testing. |
| AI | Authorized retrieval and citations, scoped caches and indexes, deletion of derived data, and tests for hostile content and unauthorized retrieval. Keep human approval for record changes and integration actions. |
| Production readiness | CI on disposable data, staging with HTTPS and production identity/email, dependency and authorization review, backup and restore, rate-limit and failure rehearsals, monitoring, and operational documentation. |
| Full application launch | Run a controlled beta, close launch-blocking findings, set support and incident ownership, and obtain approval after staging and rollback review. Evaluate billing only if needed. |

[Architecture and current limits](ARCHITECTURE.md) · [Reproducible setup](LOCAL_SETUP.md) · [Verification](TESTING.md)
