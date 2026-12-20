# Workspace authorization

Use the [local Keycloak sandbox](IDENTITY.md) with a separate PostgreSQL volume. Migration `0003` adds workspaces, memberships, and a workspace ID to project data. Existing records keep their values and remain unassigned. The single-user mode reads only unassigned rows. The signed-in workspace mode reads only records belonging to one authorized workspace.

## Start work on a task

1. Sign in. If you belong to one workspace, it opens automatically. If you belong to several, select the one you want. A new account can create its first workspace.
2. From the empty overview, choose **Create project**. Save the project to open its **Tasks** tab.
3. Choose **Add task**, enter a title, and save. Choose **Move to In Progress** next to the task.
4. After reloading, open **Projects**, then the project and its **Tasks** tab, to see the saved status. On a narrow screen, start from **Menu → Projects**.

The [local identity sandbox](IDENTITY.md) is enough to use this flow.

## Try two accounts

1. Sign in with two disposable Keycloak accounts. Open a separate browser profile or sign out between accounts.
2. As the first account, create a workspace and a project. The account becomes that workspace's owner.
3. As the second account, create a different workspace. The new workspace starts empty. In **Account**, copy the second account's Project HQ ID.
4. Switch back to the first account. Select its workspace, open **Manage members**, and add the second account's ID as a viewer.
5. As the second account, refresh the workspace list and select the shared workspace. A viewer can read its projects and search results. An editor can also change records and use the local AI helper. Owners can manage the membership list. The original owner cannot be removed or reassigned in this milestone.
6. As the owner, remove the second account's membership. Its next request for the shared workspace should be rejected. The second account still has access to its own workspace.

## How a request gets its scope

The browser sends the selected workspace ID in `X-Workspace-ID` with its session cookie. FastAPI checks the cookie and looks up the signed-in account's membership in that workspace. The data queries use the workspace ID from the verified membership. The browser's selection alone grants no access. Missing sessions receive HTTP 401, missing selections or disallowed actions receive HTTP 403, and unrelated workspaces and records return HTTP 404.

Reads, writes, search, activity, counts, and the local AI helper use the same scope. The API validates related project IDs and task dependencies against that scope. Write requests also check the browser origin. Notion endpoints stay disabled in workspace mode until credentials and mappings can be managed per workspace. Membership management currently uses existing Project HQ account IDs. Email invitations, ownership transfer, and workspace deletion belong to the collaboration milestone.

## Existing data and rollback

Keep an independent backup before applying migrations to an existing installation. An unversioned baseline database still uses the documented validated stamp at `0001`, then upgrades to `0003`. The upgrade leaves existing rows unassigned and requires a new sign-in for any session created before workspace accounts existed. Assigning old rows to an owner or importing them to a workspace is an explicit future operation. The downgrade checks for workspace data before dropping ownership columns, so a return to the old API cannot silently expose shared records.
