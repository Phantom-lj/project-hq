# Manual testing for the local MVP

Use the latest verified commit, `406cbf4b410c642fdd737ea0a783da62bc1c5252`, available in this checkout on the local branch `codex/core-task-flow-9a61`. The production build and all 10 backend tests passed on that commit. [Recorded results](BUILD_STATUS.md#core-task-flow-follow-up-2026-12-10)

## Prepare a disposable test copy

In Ubuntu WSL, open Bash in your Project HQ repository. Start your local Docker engine and check that `docker compose version` works. Keep this terminal open for the commands below. The archive gives you a clean copy of the tested files. The fresh Compose names give the tests their own volumes.

```bash
qa_commit=406cbf4b410c642fdd737ea0a783da62bc1c5252
qa_copy="$(mktemp -d)"
qa_run="phq-manual-$(date +%s)"
git -c "safe.directory=$PWD" archive --format=tar -o "$qa_copy/source.tar" "$qa_commit"
mkdir "$qa_copy/repo"
tar -xf "$qa_copy/source.tar" -C "$qa_copy/repo"
cd "$qa_copy/repo"
unset NOTION_TOKEN
```

Use example data and email addresses ending in `@example.test`. The commands below use loopback ports. If a port is in use, identify the service before stopping anything. Installers, migrations, and restarts in this guide target the disposable Compose volumes.

## 1. Default SQLite and persistence

```bash
qa_sqlite() { docker compose --env-file /dev/null -p "${qa_run}-sqlite" -f docker-compose.yml "$@"; }
qa_sqlite run --rm -T api alembic upgrade head
qa_sqlite up -d --build --wait
qa_sqlite exec -T api alembic current
curl --fail --silent --show-error http://localhost:8000/api/health
```

- [ ] Expect `0003 (head)` and zero projects, tasks, and ideas. Open the dashboard and look for **Create your first project**. [SQLite dashboard](http://localhost:3000)
- [ ] Create **Library repair day**, add **Inspect workbench**, and choose **Move to In Progress**. Recreate the API using the command below, reload the browser, and reopen the project’s **Tasks** tab. The same task should still say **In Progress**.

```bash
qa_sqlite up -d --no-deps --force-recreate --wait api
curl --retry 10 --retry-all-errors --retry-delay 1 --fail --silent --show-error http://localhost:8000/api/health
```

Once the browser confirms persistence, run `qa_sqlite stop`.

## 2. Signed-in workspace setup

This uses local Keycloak, Mailpit, and a separate PostgreSQL volume. Copilot setup is optional.

```bash
export PROJECT_HQ_POSTGRES_PASSWORD="$(openssl rand -hex 20)"
export PROJECT_HQ_POSTGRES_URL="postgresql+psycopg://project_hq:${PROJECT_HQ_POSTGRES_PASSWORD}@db:5432/project_hq"
export PROJECT_HQ_SIGNIN_SECRET="$(openssl rand -hex 32)"
export KEYCLOAK_ADMIN_PASSWORD="$(openssl rand -hex 20)"

qa_signed() {
  docker compose --env-file /dev/null -p "${qa_run}-signed" \
    -f docker-compose.yml -f docker-compose.postgres.yml -f docker-compose.identity.yml "$@"
}

qa_signed up -d --wait db
qa_signed run --rm --no-deps -T api alembic upgrade head
qa_signed up -d --build --wait
qa_signed exec -T api alembic current
```

- [ ] Expect `0003 (head)`. Choose **Continue to sign in → Register** and use `qa-owner@example.test`. Open the verification email from Mailpit and finish setting the password. The app should prompt you to create the first workspace. [Signed-in app](http://localhost:3080) · [Mailpit](http://localhost:8025)
- [ ] Create **Tool Library**. Its dashboard should be empty. Sign out under **Account**, then sign in again. With one workspace, it should open automatically. Reload and confirm the session still works.
- [ ] To test recovery, sign out, choose **Forgot Password?** on the Keycloak page, and follow the Mailpit link to set a new disposable password. Expect the new password to work and the old one to be rejected.

## 3. Core workflow on desktop and a phone-width screen

- [ ] On desktop, create **Tool Library Launch**. Saving should open the project's **Tasks** tab. Choose **Add task** and create **Confirm storage access**. The form should already show the project and a Todo status. Choose **Move to In Progress**, reload, then reopen **Projects → Tool Library Launch → Tasks**. The task should still be In Progress.
- [ ] Register `qa-visitor@example.test` in a separate browser profile or after signing out. Create its own **Field Notes** workspace, then sign out and back in. Set the browser viewport to about **360 px** and repeat the same flow with **Winter Survey** and **Review the checklist**. After reload, use **Menu → Projects**. **Add task** and the status button should be reachable without horizontal page scrolling. Try the status button with Enter.
- [ ] In **Tool Library Launch**, add **Publish opening hours**. In builds with the creation refinements, expand **Optional details** to set **Confirm storage access** as its prerequisite and enter an assignee and due date. Save and reopen the task to check all three fields. Try a task title of 221 characters and confirm the editor shows a field error and keeps the draft open. In the refined editor, press Escape and choose **Keep editing** or **Discard changes**.
- [ ] In **Knowledge**, create a linked idea, research item, and decision. Create a linked milestone from **Projects → Milestones**. Find the research item using the header search, then check the project's **Research**, **Decisions**, and **Milestones** tabs. Confirm the idea shows the project in Knowledge and check **Overview → View activity** for the changes.
- [ ] Try deleting only the disposable project while it still has linked records. Expect an error asking you to remove or reassign them. Keep the project for the access and Copilot checks.
- [ ] As the owner, choose **Settings → Open local assistant** and ask for priorities. Check that the answer only uses the selected workspace’s records. This uses the built-in planning rules.
- [ ] Finish both tasks with **Done**, then edit the project to **completed** and **100%**. Check the Completed project filter after reload.

## 4. Workspace isolation with two accounts

- [ ] Before sharing, each account should see only its own workspace and project. Search from each workspace for the other account’s distinctive task title and expect no results.
- [ ] In the visitor account, copy the ID listed under **Account**. As the owner, open **Settings → Manage members**, paste that ID, and add it as a **Viewer** to Tool Library. As the visitor, refresh workspaces or sign in again. The shared workspace should appear and allow viewing a task without editing it.
- [ ] As the owner, change the visitor to **Editor**. After the visitor refreshes workspaces, they should be able to edit a disposable task. Remove the membership as the owner, then check that the visitor can no longer open the shared workspace and can still open Field Notes.
- [ ] A request without a signed-in session should return HTTP 401.

```bash
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:8082/api/projects
```

## 5. Optional local Copilot

Keep the signed-in sandbox running and use the same terminal. The one-time model download requires internet access. The model runs locally after setup.

```bash
unset PROJECT_HQ_COPILOT_MODEL
qa_copilot() { qa_signed -f docker-compose.copilot.yml "$@"; }
qa_copilot run --rm --no-deps -T ollama-download
qa_copilot up -d --build --wait
```

- [ ] In **Winter Survey** or another active test project, create a blocked task and one task that depends on it. Open **Copilot**, pick that project, and try **Summarize project**, **Suggest tasks**, **Recommend priorities**, and **Analyze blockers**.
- [ ] Compare **Recorded facts** with the actual task statuses. Check that blocker analysis uses the recorded prerequisite, and that the other workspace’s projects are absent from the selector. Suggestions are advisory and can overlap existing tasks. Open the task board again and confirm its records are unchanged.
- [ ] Run `qa_copilot stop ollama`, then submit another request. Expect an unavailable-model message. Check that normal Tasks navigation still works.

## Finish the test session

You can also repeat the backend regression suite while the signed-in stack’s disposable database is running. It checks migration and legacy SQLite fixtures, field validation, identity and role enforcement, and Copilot request handling.

```bash
qa_signed run --rm --no-deps -T \
  -v "$PWD/backend/tests:/app/tests:ro" \
  -e DATABASE_URL=sqlite:// -e PROJECT_HQ_AUTH_MODE=legacy \
  -e "PROJECT_HQ_TEST_POSTGRES_URL=$PROJECT_HQ_POSTGRES_URL" \
  api python -m unittest discover -s tests -v
```

Expect `Ran 10 tests` and `OK`. When done, run `qa_copilot stop` if you enabled Copilot or `qa_signed stop` otherwise. Stop retains the disposable volumes. To repeat fresh-install checks, start a new test session with a new Compose name.

Live Notion and external email, advanced collaboration, RAG and autonomous actions, and production release readiness remain outside these checks. [Full launch checklist](ROADMAP.md)
