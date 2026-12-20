# Public landing page review

The page adapts the approved `ProjectLanding`, `SampleDashboard`, and scoped stylesheet from `design-reference/Project-HQ-UI-Kit.zip`. The approved logo, ridge artwork, Space Grotesk, and Inter are served locally with the supplied font licenses. The landing page appears at the signed-out root in Keycloak mode. The signed-in workspace and default SQLite entry continue using the existing application.

## Full-page screenshots

These images show the production build with the approved fonts loaded. The dimensions are browser viewport sizes before full-page capture.

| Viewport | Screenshot |
| --- | --- |
| Desktop 1440 × 900 | `landing-review/landing-1440x900.jpg` |
| Laptop 1366 × 850 | `landing-review/landing-1366x850.jpg` |
| Tablet 768 × 1024 | `landing-review/landing-768x1024.jpg` |
| Mobile 390 × 844 | `landing-review/landing-390x844.jpg` |
| Mobile 360 × 800 | `landing-review/landing-360x800.jpg` |

## Comparison with the approved mockup

- The implemented navigation, hero, and dashboard preview start at the same heights as the offline reference at all five tested sizes. The preview's width also matched at all five sizes. Measured lower-section differences were small. The final CTA begins 4 px later on desktop and laptop, 10 px later on tablet, and 7 px later on the two mobile sizes.
- The implementation renders the supplied standalone ridge asset in the hero and final CTA. The offline HTML capture did not display it on mobile. The midnight and indigo palette, visual hierarchy, and feature grid come from the approved package.
- **Preview dashboard** scrolls to the synthetic illustration. The plan example now lets visitors select sample records, create an example in memory, and reset it. Footer links lead to real destinations. The review strip and the sample GitHub and Privacy links are omitted.
- Entrance animation and reveals respect reduced-motion preferences. The captures use reduced motion so section alignment can be compared in a stable state.

## Functional review

- **Sign in** opens the existing Keycloak sign-in flow. **Get started** requests Keycloak registration with `prompt=create` using the same protected callback. [Keycloak registration guidance](https://www.keycloak.org/docs/latest/server_admin/)
- Same-tab sign-in stores only app destination parameters and restores them after the callback. Workspace access is decided by the existing server-side checks. The marketing preview is synthetic, and the plan demo makes no workspace writes or AI calls.
- All 30 backend tests passed. The Next.js production build passed compilation, TypeScript checks, and static generation. Edge checks covered all five viewport widths without document overflow, local fonts and artwork, working section links and browser Back, the plan demo, sign-in and deep-link restoration, second-account isolation, and the default SQLite dashboard.
- A new disposable account completed mobile registration, Mailpit email verification and password setup through **Get started**. Desktop sign-out returned to the landing page. The existing narrow workspace chooser clipped the **Sign out** button in its Account popover during the test. This belongs to the later shell phase.

The landing page awaits visual acceptance. The authenticated dashboard and Keycloak theme still use the established baseline. To preview locally, use the [Keycloak setup](IDENTITY.md) and open Project HQ in a signed-out browser profile.
