# Project HQ testing

## Reproduce the checks

Run frontend checks from `apps/web` with Node.js 22 and lockfile dependencies:

```bash
npm ci
npm run lint
npm run typecheck
npm run build
npm run build:portfolio
```

The portfolio command emits `out/index.html`. [Static preview](PORTFOLIO_DEPLOYMENT.md#preview-locally)

With the [backend dependencies installed](LOCAL_SETUP.md#sqlite-single-user), run `python -m unittest discover -s tests -v` from `backend`. The suite uses disposable SQLite data. To include the PostgreSQL lifecycle case, set `PROJECT_HQ_TEST_POSTGRES_URL` to a disposable PostgreSQL instance with permission to create test schemas. Use an empty test database for `python -m alembic upgrade head`, `python -m alembic current`, and `python -m alembic check`.

## Browser checklist

- **Portfolio:** enter the demo, create a project and task, switch its status, and reload. Check search, Calendar, Library, the simulated Copilot reply and proposal review, and reset. Repeat representative navigation and editing on a narrow screen.
- **Full app:** register two disposable accounts. Verify email and recovery through Mailpit. Create an empty workspace, then verify that a viewer can read shared records and cannot write or open records in a separate workspace.
- **AI and knowledge:** use synthetic records. Test each configured provider separately. Verify external-send consent, selection and cancellation, explicit approval, retry behavior, and scoped knowledge access. The automated provider tests simulate transport and inference.

## Recorded acceptance evidence

| Evidence | Recorded result |
| --- | --- |
| Local MVP user acceptance | User reported 29 of 29 checks passed across startup, identity, project management, Copilot, isolation, and persistence. |
| Local Priorities 6–10 user acceptance | User reported a pass including live Gemini, OpenAI, and Ollama. Individual model IDs and per-check outcomes were unspecified. |
| Portfolio release checkpoint `5ae6b4f` | Full and static frontend builds, lint, type checking, and 30 backend tests passed. SQLite and PostgreSQL lifecycle cases passed. PostgreSQL reached `0013` with no pending schema changes. |
| Portfolio release browser checks | Desktop and 360 × 800 flows passed. The static browser run recorded zero API or external requests. Full-app tests exercised disposable Keycloak accounts, workspace switching, viewer restrictions, and workspace isolation. |
| Visual acceptance | Landing, authentication and onboarding, workspace, execution, Copilot, knowledge, settings, and responsive layouts were reviewed across the overhaul. Desktop, tablet, and narrow mobile browser evidence was recorded. |

## Repository cleanup verification

This pass started from `5ae6b4f679716895228269b1b578f6b12904aa94` and changed documentation, screenshots, and local repository organization. Earlier product acceptance remains separate from the checks below.

| Check | Result |
| --- | --- |
| Frontend | ESLint and TypeScript passed with the lockfile dependencies. The full Next.js 16.5.1 production build and the portfolio static export passed. |
| Backend | All 30 tests passed in 8.991 seconds, including the SQLite and PostgreSQL lifecycle tests. The fresh PostgreSQL test instance reached `0013 (head)` and `alembic check` reported no new upgrade operations. PostgreSQL used temporary in-memory storage. |
| Configurations | The combined PostgreSQL, Keycloak, external AI, and Ollama Compose configuration resolved. All 13 migration revisions, application source, lockfiles, Docker files, and Vercel configuration were retained without changes. |
| Hosted showcase | A clean browser opened the live landing page and entered the synthetic workspace. The Projects and Knowledge Library views loaded for the README screenshots. |
| Documentation and publication candidate | Relative documentation links and section anchors resolve. All seven screenshot files are present and distinct. The current source scan found no credential signatures, private workstation paths, or database files among the publication candidates. Older commits still contain non-no-reply author metadata. |

## Remaining verification

Production identity configuration, real outbound email, live Notion sync, distributed limits, backup and restore, full assistive-technology coverage, and staging/operational reviews remain outside the portfolio evidence. Detailed old reports were archived outside the checkout. This repository retains the current test instructions, summary evidence, and [open roadmap](ROADMAP.md).
