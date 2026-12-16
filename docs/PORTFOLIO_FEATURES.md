# Priority 10 local acceptance

For the prepared acceptance stack and the cumulative Priorities 6–10 checklist, see [Final functional acceptance](FINAL_ACCEPTANCE.md).

Use the [local Keycloak sandbox](IDENTITY.md) with a disposable Compose project name and test accounts. Its database should report revision `0013 (head)`. Open [Project HQ](http://localhost:3080). Run the steps once on desktop and again with the browser set to 360 × 800. Use a different disposable account on mobile to check isolation.

1. Sign in and create a regular workspace. Open **Projects** and check that it starts empty.
2. Choose **Plan a project → Software release**. Rename the project and one task, deselect one record, and select **Confirm and create project**. Open the project tabs and verify the edits and the remaining starting records. Reload to check persistence.
3. Open **Plan a project → Research project**. Discard the draft. Confirm that the project list count stays the same. Closing the dialog keeps the original draft available under **Unfinished drafts**. Reopening loads the original proposal, so edits are committed only with confirmation.
4. Press **Ctrl+K** (or **Cmd+K**), type **New task**, then press **Down** and **Enter**. The normal task editor should open for review. Press **Esc** to close it. Search for the project by name through the palette and open it. On mobile, use **Quick actions** in the header.
5. Open **Account → Try sample workspace**. Confirm the demo label and the **Community bike-share pilot** project. Browse the milestones or the blocked task. Switch back to your regular workspace and check that its project list is unchanged. A second test account should see its own demo after opting in. Copy the first account's demo URL into the second account's session and check that access is denied.

## Optional live AI acceptance

Use a configured model from [managed AI settings](MANAGED_AI_ACCEPTANCE.md), workspace BYOK, or the [local Ollama setup](COPILOT.md). Use disposable, synthetic descriptions and records. Templates, quick actions, and the demo work without a model.

1. From **Projects → Plan a project**, describe a realistic project with a goal and constraints, then select a model. For an external model, check the consent box to send the description. The planning request sends that description and the planning instructions.
2. Select **Generate plan with AI**. Check that the review includes a task, milestone, research item, idea, and proposed decision. Edit the goal, deselect an item, and confirm. Confirm that the project and selected records appear once. If a provider cannot produce a complete plan, the app reports the failure and leaves existing project records available.
3. Open the new project's **Briefing** tab. Pick **Daily briefing**, select a model, and confirm external sharing if using a cloud provider. Check that the as-of date and the count of open tasks and milestones due today match the saved records. The calculated facts are displayed separately from the generated advice. Change a due date and request a new briefing to verify the updated count.

The browser and backend AI runs recorded for this milestone used simulated provider responses. Live model quality and latency for these new prompts are pending manual verification.
