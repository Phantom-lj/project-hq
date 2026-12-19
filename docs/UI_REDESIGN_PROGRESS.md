# Project HQ visual overhaul progress

Batch 01 covers the public landing page, Batch 02 covers authentication and onboarding, and Batch 03 covers the authenticated shell and core workspace. [Landing page review](LANDING_PAGE_REVIEW.md)

## Batch 02 review gallery

`auth-review/contact-sheet.jpg`

| Screen | Desktop 1440 × 900 | Mobile 390 × 844 |
| --- | --- | --- |
| 1. Sign in | `auth-review/desktop-sign-in.jpg` | `auth-review/mobile-sign-in.jpg` |
| 2. Registration | `auth-review/desktop-registration.jpg` | `auth-review/mobile-registration.jpg` |
| 3. Email verification | `auth-review/desktop-verification.jpg` | `auth-review/mobile-verification.jpg` |
| 4. Password recovery | `auth-review/desktop-recovery.jpg`, `auth-review/desktop-reset-password.jpg` | `auth-review/mobile-recovery.jpg`, `auth-review/mobile-reset-password.jpg` |
| 5. Workspace onboarding | `auth-review/desktop-onboarding.jpg`, `auth-review/desktop-workspace-ready.jpg` | `auth-review/mobile-onboarding.jpg`, `auth-review/mobile-workspace-ready.jpg` |
| Supporting states | `auth-review/desktop-incorrect-password.jpg`, `auth-review/desktop-logout.jpg` | |

## Implementation and visual decisions

- The Keycloak theme in `infra/keycloak/themes/project-hq/login` extends the installed 26.8.2 login theme. A footer extension supplies the artwork, logo, and homepage link. CSS supplies the split, the soft-white 385 px form column, input states, validation, and the compact mobile header. Keycloak still generates and submits its forms, including its password visibility, resend, required action, recovery, and logout controls. The custom theme does no credential processing. [Keycloak theme documentation](https://www.keycloak.org/ui-customization/themes)
- The draft registration in the kit covers visual direction. Real registration collects the realm's existing required account details. Keycloak sends the email and asks for a password after verification. The sign-in page uses the realm's email-only label and leaves the real password visibility control and Forgot Password placement intact.
- The Next.js onboarding frame uses the same artwork and fonts in its own stylesheet. It uses the regular workspace creation service. An explicit choice opens the existing blank project editor, AI planner, template picker, or private demo. First-time users can still share their account ID and refresh the workspace list. Only the opt-in demo creates sample records.
- The identity Compose stack mounts the theme and the shared approved assets read-only. A new realm imports the theme selection. Existing local realms can select it in Keycloak's settings without reimporting the realm or modifying accounts. [Local identity setup](IDENTITY.md)

## Verification and limits

| Check | Result |
| --- | --- |
| Backend regression | All 30 tests passed, including session expiration, logout, and workspace isolation. |
| Frontend build | Next.js 16.5.1 production compilation, TypeScript checks and static generation passed. |
| Desktop and mobile | All five areas were checked at 1440 × 900, 390 × 844, 1366 × 850, 768 × 1024 and 360 × 800. The final checks compared document width with the requested viewport. |
| Identity | Disposable browser accounts completed landing-to-sign-in navigation, registration, Mailpit verification, password setup, recovery and reset, sign-out, and return to the landing page. Login with the reset password and session persistence after reload passed. Desktop also checked incorrect password and Keycloak's password visibility toggle. |
| Workspace actions | Verified a regular workspace starts empty, blank project creation, a template draft opening, the AI planner opening, and explicit private demo access. |

The planner was tested with no model configured. This batch did not make live AI calls. Real email delivery and browser-driven session expiration were not exercised. Wider assistive-technology coverage remains a separate check. The disposable test stack is stopped and its PostgreSQL and Keycloak volumes were retained. Batch 02 awaits visual acceptance.

## Batch 03 — Application shell and core workspace

`core-review/contact-sheet.jpg`

| Screen | Desktop 1440 × 900 | Mobile 390 × 844 |
| --- | --- | --- |
| 1. Application shell | `core-review/desktop-shell.jpg` | `core-review/mobile-shell.jpg` |
| 2. Main dashboard | `core-review/desktop-dashboard.jpg` · `core-review/desktop-dashboard-light.jpg` | `core-review/mobile-dashboard.jpg` |
| 3. Projects | `core-review/desktop-projects.jpg` | `core-review/mobile-projects.jpg` |
| 4. Project workspace | `core-review/desktop-project-workspace.jpg` | `core-review/mobile-project-workspace.jpg` |
| 5. Project creation | `core-review/desktop-project-creation.jpg` | `core-review/mobile-project-creation.jpg` |

### Implementation and visual comparison

- The shell uses the approved logo, Inter, indigo accents, outline icons, shared light and dark tokens, and a 232 px expanded sidebar. The narrow layout opens navigation in a dialog with room for the workspace selector. The browser remembers the color theme. The existing route and workspace selection logic still restores authorized links. The same navigation powers breadcrumbs, project tabs, and the command palette.
- The dashboard reads calculated totals, project health, deadlines, milestones, and activity from the active workspace. The project list applies view and filter controls to those same authorized projects. Project colors and icons are derived from the project ID, so they remain consistent and require no new database fields.
- The project header brings progress, health, and editing controls together. All existing project destinations remain reachable, including Ideas, Schedule, Report, Knowledge Hub, and Copilot, so the project navigation has more tabs than the prototype. A task can be marked complete directly from its board card with the keyboard.
- The three creation choices use the existing project editor, AI planner, and template picker. The prototype shows an inline AI mockup. The real planner opens in its existing dialog, where the user chooses a model, reviews any external-send disclosure, and confirms the selected records. The dashboard briefing action opens the authorized project Copilot and waits for the user to send a request.
- The visual reference uses illustrative trend lines and a mock briefing. The real dashboard uses dated records, progress bars and empty states. It calculates project health from existing project records and labels upcoming work with its project.

### Verification and limits

The full backend suite passed all 30 tests. PostgreSQL upgraded to revision `0013` on a fresh database. Both SQLite and PostgreSQL migration lifecycle checks passed, and Alembic found no pending schema operations. The API image built. The final Next.js 16.5.1 production build passed compilation, TypeScript and static generation.

Edge layout checks passed for all five screens at 1440 × 900, 1366 × 850, 768 × 1024, 390 × 844 and 360 × 800. The disposable browser workflow exercised two signed-in accounts, workspace switching, viewer denial, task completion and progress, project creation and editing, filters, palette keyboard access, theme persistence, browser Back and reload. AI plan cancellation, edited selective approval, and duplicate prevention used a simulated provider with the real authorization and database flows. Live provider behavior and full assistive-technology conformance remain outside this batch's coverage. Batch 03 is ready for visual review.

## Batches 01–08 — Combined portfolio review

[Open the complete screenshot gallery and recruiter walkthrough](portfolio-review/README.md) · [Review the combined verification results](BUILD_STATUS.md#complete-visual-overhaul--batches-0108)

- Workspace Calendar and Timeline combine the task and milestone data with real project targets. Undated work remains available and selecting a record opens its working editor.
- The task editor uses a responsive side drawer and retains checklists, subtasks, assignment and status controls. The shared workspace CSS applies the approved visual system without affecting the landing page or Keycloak.
- The combined Library loads the three existing authorized libraries. Each record opens its regular editor. The individual library tabs retain bookmarks, tag filters and exports.
- Copilot presents history beside the conversation on desktop and stacks them on smaller screens. The model, scope, and consent are visible where the user sends data. Copilot proposals stay attached to the actual response or import they came from.
- Account, workspace and AI settings have separate destinations. The authority to view or change those settings still comes from the server. The sample workspace remains an explicit account action.
