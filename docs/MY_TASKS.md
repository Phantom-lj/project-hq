# Verify My Tasks locally

Start the [local Keycloak and PostgreSQL sandbox](IDENTITY.md) with a fresh Compose project name and migrate to the current Alembic head. Register a disposable account, create a workspace and two projects, and use synthetic records. My Tasks works without AI setup.

1. Open **My Tasks → Quick add task**. Enter a title and select a project. Open **Optional details** to set a priority and due date, then save. The task should appear in **My Tasks** and the regular **Tasks** board.
2. Create tasks due yesterday, today, and tomorrow across the two projects. Add an undated task. Check **Overdue**, **Today**, **Upcoming**, and **All**. Mark a task done and verify it moves into **Completed** and leaves the open date views. Date views use the browser's local calendar date.
3. Filter by project, priority, status, and title. Switch between deadline, priority, and newest sorting. The summary counts reflect all your assignments in the selected workspace. Filters narrow the results below the counts.
4. Open an existing task. Under **Assignment, subtasks and checklist**, add a subtask and select **Assign subtask to me**. Add a checklist item and check it off. Use **Close record** or **Cancel** to close the task editor. The assignment, subtask, and checklist actions save immediately. After reloading, verify the subtask still appears in My Tasks and the checklist item stays checked in the parent task.
5. In **Tasks**, create an unassigned task. Open it and choose **Assign to me**, then verify it appears in My Tasks. Reopen it and choose **Unassign myself**. Its original assignee text, if any, stays on the task.
6. Repeat quick add, subtask creation, checklist add and toggle, and reload at **360 × 800** using the browser's responsive mode. Use **Menu → My Tasks** on the narrow screen. On desktop, also check that **Enter** in the subtask or checklist field submits that item and keeps the task editor open.
7. With a second disposable account, create a separate workspace and a personal task. Verify neither account can see the other's workspace tasks. Add the second account as a viewer in the first workspace. In the shared workspace it can review task details and checklists, but cannot assign or edit them. An editor can claim an unassigned task but cannot overwrite somebody else's account assignment.
8. In the disposable workspace only, delete the parent task from the **Tasks** board. Its subtasks should remain in the same project as independent tasks. The deleted task's own checklist is removed.

Stop the sandbox with `hq_identity stop` to keep its volumes.
