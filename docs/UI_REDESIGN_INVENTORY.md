# Project HQ frontend inventory

This inventory describes the verified `v0.6.0-feature-complete` baseline at `ab67e7ed5f012839cc08690151f002279f0078ec`. The main UI is a Next.js App Router client application in `apps/web/app`. Keycloak serves its own pages. The current frontend has two global stylesheets and uses native HTML controls alongside React components. [Redesign proposal](UI_REDESIGN_PLAN.md)

## Baseline screenshots

Captured on 17 December 2026 in headless Edge, using the local disposable audit stack and the synthetic Community bike-share demo. Desktop captures are 1440 × 1000 and mobile captures are 360 × 800. These are viewport captures. Copilot preset and briefing images show the genuine no-model state in this screenshot environment. Earlier user-reported live acceptance is recorded separately. [Build evidence](BUILD_STATUS.md)

| Surface | Desktop | Mobile |
| --- | --- | --- |
| Project HQ entry | `ui-baseline/desktop-entry.jpg` | `ui-baseline/mobile-entry.jpg` |
| Keycloak | `ui-baseline/desktop-keycloak-sign-in.jpg`, `ui-baseline/desktop-keycloak-register.jpg` | `ui-baseline/mobile-keycloak-sign-in.jpg` |
| Shell and dashboard | `ui-baseline/desktop-dashboard.jpg` | `ui-baseline/mobile-dashboard.jpg`, `ui-baseline/mobile-navigation.jpg`, `ui-baseline/mobile-quick-actions.jpg` |
| Projects | `ui-baseline/desktop-projects.jpg`, `ui-baseline/desktop-project-overview.jpg`, `ui-baseline/desktop-project-plan.jpg` | `ui-baseline/mobile-project-overview.jpg` |
| Tasks | `ui-baseline/desktop-kanban.jpg`, `ui-baseline/desktop-my-tasks.jpg` | `ui-baseline/mobile-kanban.jpg`, `ui-baseline/mobile-my-tasks.jpg` |
| Schedule | `ui-baseline/desktop-calendar.jpg`, `ui-baseline/desktop-timeline.jpg` | `ui-baseline/mobile-calendar-agenda.jpg` |
| Copilot and briefings | `ui-baseline/desktop-copilot.jpg`, `ui-baseline/desktop-copilot-import.jpg`, `ui-baseline/desktop-briefing.jpg` | `ui-baseline/mobile-copilot.jpg` |
| Knowledge and settings | `ui-baseline/desktop-knowledge.jpg`, `ui-baseline/desktop-settings.jpg` | `ui-baseline/mobile-knowledge.jpg`, `ui-baseline/mobile-settings.jpg` |

## Routes and entry points

| Surface | Address or component | Access and behavior |
| --- | --- | --- |
| Project HQ root | `/` and `page.tsx` | Public sign-in screen, loading and sign-in error. The same URL loads the workspace chooser or app after sign-in. The legacy local configuration opens directly into the single-user app. |
| Main views | `/?workspace=<id>&view=<view>` | View keys are `dashboard`, `projects`, `tasks`, `my-tasks`, `ideas`, `research`, `decisions`, `milestones`, `ai`, `copilot`, `activity`, and `settings`. The default view is Dashboard, labelled **Overview**. The signed-in shell exposes My Tasks and Copilot. Legacy-compatible views can omit the workspace parameter. |
| Project workspace | `/?workspace=<id>&view=projects&project=<id>&tab=<tab>` | Overview, Tasks, Schedule, Milestones, Report, Briefing, Research, and Decisions. Overview is the default tab. Briefing belongs to the signed-in experience. |
| Sign-in failure | `/?signin=failed` | Inline sign-in error and retry link from the root identity gate. |
| Unknown pathname | Next.js default 404 | The app has no custom `not-found.tsx`. Unknown query views fall back to Overview. Calendar mode, library filters, record dialogs, search results, and Copilot modes stay within the current page. |
| Identity entry and callback | API `GET /api/auth/login`, `GET /api/auth/callback`, `GET /api/auth/session`, `POST /api/auth/logout` | Browser switches between the app and Keycloak; the API owns session setup and sign-out. Keycloak also has a server-side logout endpoint on the API. |
| Keycloak screens | Realm `project-hq`, under `/realms/project-hq/protocol/openid-connect/` and `/realms/project-hq/login-actions/` | Stock sign-in, registration, email verification and required actions, password reset, logout confirmation when applicable, and provider error pages. |
| Local service utilities | API `/docs`, `/redoc`, `/openapi.json`, and scoped `/api/health`; Mailpit `/`; Keycloak `/admin/` | Framework API documentation, workspace health, local email and identity administration. These are served outside the Next.js shell. |

There is a single authored Next.js page. The root sign-in screen is the existing public-facing surface. Landing pages, onboarding campaigns, billing, and a public recruiter experience have no authored application routes.

## Screens and navigation

| Screen or interaction | Current content and entry |
| --- | --- |
| Sign in and choose workspace | `IdentityGate` checks the session, shows the sign-in action, and then hands off to `WorkspacePicker`. The chooser supports selecting or creating a workspace and opening a private demo. |
| Signed-in header and Account | Workspace selector, scoped search, Quick actions, mobile Menu, account email and ID, refresh list, create workspace, demo and sign-out. Demo selection loads the normal workspace shell with a private sample-data notice. |
| Overview and Activity | Portfolio metrics, first-project empty state, project cards, recent activity, quick capture, and a full chronological activity list via **View activity**. |
| Projects and Milestones | Filterable project cards with progress indicators, manual creation and Plan a project. **Project views** switches between the portfolio and the workspace milestone table. |
| Project header and tabs | Project name, status and actions, Back to projects, and wrapping tab navigation. **Overview** shows progress, milestone counts, health, upcoming dates and recent events. **Tasks** is a scoped list with a direct In Progress button. |
| Schedule and Report | **Schedule** contains month calendar, selectable date and agenda, chronological Timeline and undated work. **Report** shows a current snapshot and a copy button. **Briefing** offers provider-backed project, daily, and risk prompts. |
| Project records | **Milestones**, **Research**, and **Decisions** project tabs open shared record dialogs. The global **Tasks** board offers status columns, title/status/priority filters, paging controls for horizontal scrolling, and button-based state changes. |
| My Tasks | Personal counts, All/Today/Upcoming/Overdue/Completed views, filters, sorting, quick add, and completion. Task dialog includes assignment, subtasks and checklist. |
| Knowledge | Ideas, Research, and Decisions libraries with tabs, filters, and Markdown editing/preview. Record details offer bookmarks, related records, attachments and Markdown download. The workspace owner can export a ZIP from the library. |
| Copilot | Project selection and **Chat**, **Presets**, and editor-only **Import** modes. Chat includes conversation list and search, rename/delete, transcript, regeneration, copy, save as Research, and proposal review. Presets show recorded facts and generated answers. Imports save original text or Markdown and optionally extract a proposal. |
| Local assistant | **Settings → Open local assistant**. Rule-based question form with optional project selection, response and sources. It is a distinct screen from provider-backed Copilot. |
| Settings | Workspace role, owner member management outside demo workspaces, and owner AI settings for external access and provider credentials. Legacy mode shows its own Notion status and manual sync control. |
| Shared overlays and feedback | Workspace search replaces body content with matching records. Quick actions uses a native dialog with action shortcuts and search results. The shared record dialog handles create/edit/view and unsaved edits. Plan a project uses a dialog for model selection, templates, draft review, edited records and confirmation. Existing-record proposals appear inline in Copilot and imports. |

Primary navigation is Overview, Projects, Tasks, My Tasks, Knowledge, Copilot and Settings. Milestones and the three Knowledge libraries use secondary navigation. Activity and Local assistant are reachable from their parent screens. Project tabs and the current workspace/project live in the URL. Browser Back/Forward uses history state. Search and Quick actions hand off to existing views and record editors.

## Components available for reuse

| Group | Files and reusable UI |
| --- | --- |
| Shell and identity | `layout.tsx`, `identity.tsx`, `workspaces.tsx`, `app-shell.tsx`, `navigation.ts`. Session gate, account/workspace chooser, member manager, search form, skip link, sidebar and mobile menu. |
| Projects and tasks | `page.tsx`, `project-list.tsx`, `project-tasks.tsx`, `task-board.tsx`, `my-tasks.tsx`, `task-breakdown.tsx`. Metric tile, project card/progress bar, lists, board actions, filters, personal views, assignment and checklist blocks. |
| Intelligence | `project-intelligence.tsx`, `calendar-date.ts`. Overview, calendar/agenda, timeline, report, progress/health panels and local calendar helpers. |
| Records and search | `record-editor.tsx`, `knowledge-hub.tsx`, `markdown-preview.tsx`, `search-results.tsx`, `command-palette.tsx`. Shared record form and dialog, knowledge cards/details, attachment lists, safe Markdown preview, scoped search results and command dialog. |
| AI | `copilot.tsx`, `copilot-chat.tsx`, `copilot-models.tsx`, `copilot-proposal.tsx`, `text-import.tsx`, `project-plan.tsx`, `ai-settings.tsx`. Model picker, history/transcript, reply actions, privacy consent, generation feedback, editable approval controls, imports and credential settings. |

## Current frontend dependencies

The runtime manifest lists Next.js 16.5.1, React 19.3.1, and React DOM 19.3.1. Development dependencies include TypeScript, ESLint 9, the matching Next.js ESLint config, and Node/React type packages. There is no Tailwind, shadcn/ui, Lucide, Motion, Recharts, icon/font package, charting package, component framework, or runtime Markdown dependency. The lockfile and Next.js configuration remain part of the baseline. The Keycloak sandbox uses a separate pinned Keycloak 26.8.2 image.

## Styles, typography, branding, and authentication theme

- `globals.css` defines the legacy visual base, layout primitives, buttons, form fields, tables, panels, cards, status tags, board, and dialogs. `workspace-ui.css` is loaded second and adds the current shell, responsive behavior, accessibility focus rules, and feature styles. Some inline styles in `page.tsx` still handle grid spans, row borders, and spacing.
- Main tokens include background `#f5f6f2`, white panels, secondary panels `#edf1eb`, borders `#dce2d9`, text `#202c26`, muted text `#56635a`, accent `#345f4b`, accent tint `#e4eee5`, success `#42745a`, warning `#a9762c`, and error `#a14036`. Several components also use literal colors and the base stylesheet repeats some token names with earlier values. There is a light color scheme and a subtle panel shadow. Typography uses the system stack with Segoe UI on Windows. Headings use tighter tracking and bold weights, utility text and many buttons use roughly 10–13px fonts, and normal body and controls use the system family.
- The current brand is the CSS-styled **HQ** monogram with the Project HQ wordmark. The sidebar uses text glyphs. There is no tracked logo image, favicon file, illustration, or bundled web font in the frontend. Site metadata sets the name and short description.
- `infra/keycloak/project-hq-realm.json` supplies the Project HQ realm display name, account rules, Mailpit sender settings and redirect configuration. The identity Compose file mounts the realm import. There is no custom Keycloak login, email or account theme, template, theme stylesheet or image asset in the repository. The app sign-in panel and Keycloak-owned screens are styled independently.

## Responsive layouts and states

- The desktop shell has a 210px sidebar with multi-column panels and project cards. At widths around 900px it tightens shell spacing and grids. At 760px and below the sidebar becomes an inline toggled Menu, the header wraps, and grids flow to one column. Project tabs display in three columns. The desktop board has a scoped horizontal scroll region and earlier/later controls when needed. The mobile board stacks populated columns and groups empty statuses in a disclosure. Wide record tables use an overflow container. At 600px and below the calendar uses the agenda as the primary surface. Dialogs cap their height and scroll on narrow screens.
- Identity and workspace lists have loading, unavailable, signed-out, sign-in failed, and empty-workspace states. The workspace body and project detail have scoped loading and retry results. Lists, task buckets, boards, calendar, timeline, search and knowledge filters have distinct empty states.
- Shared edits report pending, saved and failed states. Native confirms are used for several deletes and the record editor offers an unsaved-changes choice. Copilot and planning show provider availability, consent, generation progress, returned content, provider errors, draft review, and approval/discard feedback. Export/download/copy controls report their outcome where handled by the app.

## Inconsistencies and accessibility review targets

- The shell uses secondary tabs in several places, while related flows also use native details, dialog headers, inline sections and browser confirms. Primary vs secondary action styling, text size, record density, margins and error presentation vary between modules. The same workspace appears through the global task board, project task list, My Tasks and Search with different record representations.
- In the captured mobile shell, the workspace name is clipped in the select. Opening Menu shifts the content down by the full navigation list. Before the first task or project, the branding, search, demo notice and filters occupy much of the first screen. Desktop gives portfolio metrics and cards more room, while small metadata and mixed glyphs make the hierarchy less distinct. Keycloak's stock dark backdrop and blue action differ visibly from the workspace's light sage styling. The no-model Copilot panel gives an owner the same generic instruction to ask an owner. These are redesign review targets. `ui-baseline/mobile-navigation.jpg` · `ui-baseline/desktop-dashboard.jpg` · `ui-baseline/desktop-keycloak-sign-in.jpg` · `ui-baseline/desktop-copilot.jpg`
- The captured views fit their viewport width in the browser measurements. This check covered the sampled states and widths. Text zoom, longer variable labels, and assistive technology still need dedicated checks.
- Existing affordances include a focus-visible outline, skip link, native modal focus handling, Escape and focus return in Quick actions, labelled fields, semantic buttons, live status and alert regions, date labels, and reduced-motion styling. Earlier checks covered desktop keyboard behavior and narrow 360 × 800 workflows.
- Review headings, focus order and announcement on history/view changes, after saving, and after dismissing non-native menus. Check button target sizes, text and status-chip contrast, text resizing, long titles, modal scrolling, calendar tab stops, and table/board overflow using keyboard and assistive technology. Several navigation surfaces use buttons with `aria-current`; test their announcements and landmarks. Browser confirms offer limited contextual UI. Keycloak and framework error screens require their own checks. No full screen-reader, zoom, or WCAG conformance assessment was performed in this audit.
