# Project HQ portfolio walkthrough

[Open the selected portfolio screenshots](../../README.md#screenshots) · [Launch the static demo locally](../PORTFOLIO_DEPLOYMENT.md#preview-locally)

The published screenshots use synthetic project records. The static demo shows simulated responses. Full application acceptance used separate disposable accounts.

## Run locally

Follow [Local Keycloak setup](../IDENTITY.md) from the repository root. Build and migrate a new named Compose project for a clean walkthrough, or reuse your current project name and its original settings to review existing authorized data. Open [Project HQ](http://localhost:3080), then use [Mailpit](http://localhost:8025) to verify a disposable address. The migration check should report `0013 (head)`. When you finish, use `hq_identity stop` from the same terminal to retain the volumes.

The private demo works with AI disabled. For live responses in your own installation, follow the [model configuration guide](../COPILOT.md) and configure credentials locally on the backend.

## Recruiter demo

1. **Show the product.** Open the public landing page, walk through the sample plan review, and choose **Try live demo**. The three sample projects show a range of work. In full mode, sign in to a disposable account to see an empty workspace before creating anything.
2. **Create a project.** Choose **Create → Use a template → Software release**. Edit the project title and a task, exclude one optional record, and confirm. The new project shows calculated progress and its starting records. The template route works without AI.
3. **Execute the work.** Open **Task board**, move a task to **In Progress** with the button, and reload. Open the task drawer to show its status, assignment, checklist, and subtasks. Open **Calendar** or **Timeline** to find scheduled and undated work.
4. **Record a decision.** Create a Markdown decision from **Library**, link it to the project, and save it. Find it again with workspace search or **Ctrl+K**. Open **Activity** to show the recorded change.
5. **Show the AI boundary.** Open **Copilot**, select a project, and note the simulated provider. Generate a proposal, edit it, and approve selected changes or discard the draft. Open **Daily briefing** to compare recorded progress with simulated recommendations. In full mode, external providers show a disclosure before sending data.
6. **Reset after the walkthrough.** Choose **Reset demo** and confirm to restore the sample state. To demonstrate workspace isolation, use two disposable accounts in full mode and check that each can open only its authorized workspaces.

At a narrow width, use the menu button for workspace navigation, switch the appearance with the header theme button, and reload to check the preference.
