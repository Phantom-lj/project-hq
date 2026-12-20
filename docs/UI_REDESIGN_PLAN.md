# Project HQ visual redesign proposal

This proposal uses `v0.6.0-feature-complete` as the functional baseline. The product should feel like a professional workspace where a recruiter can understand what the project is, open a realistic demo, and follow a task from planning to completion. Product screens should also support repeated daily use. The final logo, references, palette, and typography will follow the user's design guidance. [Current frontend inventory](UI_REDESIGN_INVENTORY.md)

## Visual direction

- Use Linear's emphasis on scannable dense work, Vercel's hierarchy and whitespace, Raycast's keyboard discoverability, Notion's readable knowledge surfaces, and ChatGPT's separation of composer and conversation as design principles. Give Project HQ its own navigation, visual identity, copy, and layout.
- Use a light, quiet workspace with distinct surface levels and one brand accent. Reserve status colors for meaningful states and add text or icon cues. Use a clear type scale for page headings, section titles, body text, and metadata. Set actual colors and font choices after the brand review.
- Prioritize the primary task per screen. The dashboard should make current work apparent. Project overview should answer what is done, what is at risk, and what is next. Copilot should keep project, provider, privacy and approval context visible throughout the workflow.

## Dependencies and styling

| Option | Recommendation |
| --- | --- |
| CSS design tokens | Adopt first. Define semantic CSS variables for canvas, surfaces, text, accent, state, focus, spacing, radius, elevation, type, and motion. CSS modules or scoped feature styles can consume them while the two legacy global sheets are retired incrementally. |
| Tailwind CSS | Defer. Its theme variables could map to the same tokens, but adding the utility build and resolving reset/cascade overlap would add migration work while the existing React screens already render. Reconsider after the shared primitives pilot if it measurably speeds implementation. [Tailwind theme variables](https://tailwindcss.com/docs/theme) |
| shadcn/ui | Defer wholesale adoption. It distributes readable component source, which can be evaluated component by component. The existing native dialog, forms, tabs and keyboard palette already have working behavior. Consider a targeted primitive if an identified interaction needs it and its dependencies are justified. [shadcn/ui introduction](https://ui.shadcn.com/docs) |
| Lucide React | Recommend as the one initial package candidate, after approval. Replace text glyphs with a consistent, tree-shakable icon set. Pair icons with labels for important actions and accessible names for icon-only buttons. Brand artwork stays separate. [Lucide for React](https://lucide.dev/guide/react/) |
| Motion | Defer. CSS is sufficient for initial hover, focus, menu and dialog transitions. Revisit if a tested layout transition needs coordinated enter/exit behavior. Any later use must respect reduced motion. [Motion reduced-motion guidance](https://motion.dev/docs/react-use-reduced-motion) |
| Recharts | Defer until a design requires an interactive chart with a specific question and real data to support it. The current percentages, counts, and schedules work with progress bars, summaries, and tables. If a chart is added, include a text or table equivalent. [Recharts API](https://recharts.github.io/en-US/api/) |
| Custom Keycloak theme | Recommend a small theme extending the installed login theme. Start with CSS, approved brand resources, and message overrides. Check sign-in, registration, verification, reset, and error screens locally against the pinned Keycloak version. Keep the same identity flow and endpoints. [Keycloak themes](https://www.keycloak.org/docs/latest/server_development/index.html#_themes) |

## Reusable components

| Layer | Proposed components and reuse |
| --- | --- |
| Foundation | Tokenized CSS for color, type, spacing, focus, and motion. Shared `Button` and `IconButton` handle size, level, disabled and pending states. `Field`, `Input`, `Textarea`, `Select` and `Checkbox` retain native form semantics, label, hint, and error associations. |
| Surfaces and feedback | `Card`, `Badge`, `Progress`, `Table` and `TableOverflow` support consistent data presentation. `Alert`, `EmptyState`, and `Skeleton` use shared status text and announcement behavior. Tooltips supplement an available label and dismiss on Escape. |
| Shell and overlays | `AppShell`, `PageHeader`, `SidebarNav`, `MobileNav`, `WorkspaceSwitcher`, `AccountMenu`, and `SectionNav` wrap the existing destination model. Retain native `Dialog` mechanics and centralize title, body, footer, focus return and destructive confirmation. The existing command palette continues to own scoped search and keyboard routing. |
| Project and knowledge patterns | Reuse the existing record fields and data hooks. Group display into `ProjectCard`, `RecordRow`, `FilterBar`, `TaskStatusBadge`, `ActivityList`, and shared knowledge previews. Calendar, timeline and report keep their existing data and date logic. |
| AI patterns | Shared `ModelPicker`, `ProviderBadge`, `ConsentField`, `ContextSummary`, `AIResponse`, `RecordedFacts`, `ReplyActions`, and `ProposalReview` present chat, presets, briefings and imports consistently. Display generated advice and calculated facts as distinct blocks. Keep existing API calls, scopes, algorithms and approval actions in the feature modules. |

Use the audited app shell and record editor as the first component pilots. Move an existing screen onto shared primitives before extracting abstractions from hypothetical use cases. Keep application data and role checks in the existing feature layer.

## Screen-by-screen sequence

| Order | Screen | Work and checkpoint |
| --- | --- | --- |
| 1 | Branding and design system | Approve logo, color and type scale. Prototype tokens and component states using synthetic data. Review button/field/dialog keyboard behavior and contrast before applying the system across screens. |
| 2 | Public landing page | Propose a public product route with a concise explanation, approved visuals, and sign-in and demo entry points. Keep existing authenticated links valid. Route the demo entry through the existing signed-in private demo flow. |
| 3 | Sign-in and registration | Apply brand to the app entry and extend Keycloak's existing login theme. Verify registration, verification, reset, error, and sign-out on desktop and mobile. |
| 4 | App shell and navigation | Unify sidebar, workspace selector, account, search and Quick actions. Check refresh, Back/Forward and role-specific actions. |
| 5 | Dashboard | Establish a hierarchy for next action, active work and activity. Retain the empty first-workspace experience and verify it with synthetic records. |
| 6 | Projects and project overview | Style the portfolio cards, project header, status, tabs, health and report. Keep both project creation paths, templates, and proposal review discoverable. Check long project names and narrow tabs. |
| 7 | Task management and My Tasks | Align project and personal task lists, quick-create forms, filters, subtasks and checklists. Verify saved statuses, keyboard creation and edit/view roles. |
| 8 | Kanban | Improve scanning across status groups and clarify the mobile stacked view. Keep status controls usable by keyboard and touch without dragging. Check historical statuses and empty columns. |
| 9 | Calendar and timeline | Clarify today, selected date, agenda, milestones and undated work. Retain the mobile agenda and verify month controls and opening records. |
| 10 | AI Copilot | Establish conversation list, model and project cues, reading width, composer, consent, error, and approval treatment. Verify chat, presets, imports and proposals for all configured modes. |
| 11 | Daily briefings | Give calculated metrics and recommendations their own visual hierarchy. Verify project/date context, reload behavior where applicable, and provider error handling. |
| 12 | Knowledge management | Unify Ideas, Research and Decisions list styles, filters, Markdown preview, linking, attachments, bookmarks and exports. Verify role-specific actions and long content. |
| 13 | Settings | Organize workspace, membership, AI provider and advanced controls. Preserve secrets handling, role boundaries and legacy integration entry points. |
| 14 | Mobile experience | Integrate mobile navigation, forms, overflow, touch and keyboard behavior across the previous batches. Verify 360 × 800, an intermediate viewport and desktop. Check text enlargement and long content. |
| 15 | Animations and final polish | Add restrained feedback and transitions. Check reduced motion, keyboard focus, screen-reader announcements, and loading/error states. Retake the same desktop/mobile references for comparison and rerun build and functional smoke checks. |

Approve the visual direction and initial component pilot before applying it across screens. Review landing and identity separately because they are entry points. Then verify each app screen against its current functional behavior and role boundaries. No code or dependency implementation is included in this proposal.
