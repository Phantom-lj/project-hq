# Project HQ development instructions

Project HQ is a standalone, industry-independent, multi-user project and knowledge management product with optional AI and integrations. Baseline: v0.4.1. Preserve the existing Next.js/TypeScript, FastAPI and SQLAlchemy stack. Read docs/ROADMAP.md and docs/BUILD_STATUS.md for phase scope and evidence.

- Explain the purpose, implementation and data flow of each significant change in beginner-friendly language.
- Work incrementally; preserve existing functionality and keep new installations empty. Never seed personal projects by default.
- Never expose secrets, databases or generated dependencies in Git. Do not deploy, push or delete existing data without explicit approval.
- Keep local-only access until authentication and workspace isolation are verified.
- Every tenant-owned operation, including search, AI, integrations and activity, must enforce server-side workspace authorization. Deny by default.
- Run relevant tests and report actual results, failures and unverified items. Update roadmap and build status with evidence, not assumptions.
- Review diffs and avoid unrelated rewrites. Stop at each approved milestone.
