# Final functional acceptance

## Recorded manual evidence

The user reported completing and passing Priorities 6–10, including live Gemini, OpenAI, and Ollama. This is an aggregate manual pass. The user supplied no individual test results, failures, model IDs, or list of omitted checks. Keep individual checklist results open until there is evidence for them. Automated, browser and provider smoke results are listed separately in [Build status](BUILD_STATUS.md).

| Manual evidence | Recorded result |
| --- | --- |
| Priorities 6–10 overall | Verified by user report |
| Gemini, OpenAI and Ollama overall | Verified by user report as live |
| Individually failed manual steps | None reported |
| Individual checklist results, model IDs, and live endpoint-by-endpoint coverage | Untested in this audit and unspecified in the user report |

## Run the checklist

Use the disposable `project-hq-final-acceptance` stack on this machine. It has its own PostgreSQL, Keycloak, and Ollama volumes. Register two fresh accounts such as `final-owner@example.test` and `final-viewer@example.test`. Use separate browser profiles. Complete email verification in Mailpit and use synthetic project data throughout.

| Service | Address |
| --- | --- |
| Project HQ | [http://localhost:3080](http://localhost:3080) |
| Mailpit | [http://localhost:8025](http://localhost:8025) |
| API health after sign-in and workspace selection | [http://localhost:8082/api/health](http://localhost:8082/api/health) |
| Keycloak discovery | [http://localhost:8081/realms/project-hq/.well-known/openid-configuration](http://localhost:8081/realms/project-hq/.well-known/openid-configuration) |

## Start, restart, and stop

In PowerShell, open the WSL shell that owns this acceptance stack.

```powershell
wsl -d Ubuntu-24.04 -u root
```

In that Bash shell, run the following and keep the shell open while testing.

```bash
systemctl start docker
hq_final() { /var/tmp/project-hq-final-acceptance/compose "$@"; }
hq_final build api web
hq_final up -d --wait db
hq_final run --rm --no-deps -T api alembic upgrade head
hq_final up -d --wait --wait-timeout 160
hq_final exec -T db pg_isready -U project_hq -d project_hq
hq_final exec -T api alembic current
hq_final exec -T api alembic check
hq_final exec -T ollama ollama list
```

The database should show `0013 (head)`, and Alembic should report no new upgrade operations. An anonymous request to API health returns HTTP 401. To check workspace health after sign-in, open the Project HQ browser console and run the following on a page with the workspace in its URL. To restart for the persistence test, run `hq_final restart` and then `hq_final up -d --wait --wait-timeout 160`. To stop and retain the data and settings, run `hq_final stop`.

```js
const workspace = new URL(location.href).searchParams.get("workspace");
fetch("http://localhost:8082/api/health", {
  credentials: "include",
  headers: { "X-Workspace-ID": workspace },
}).then(response => response.json()).then(console.log);
```

## Prepare live AI

Ollama is preloaded with `qwen2.5:1.5b` and runs on this computer. For managed Gemini and OpenAI, use the setup below if their models are absent from the model picker. Have the API model IDs that your accounts can access ready. Run these commands locally inside the same WSL shell. Enter credentials only in the hidden terminal prompts. If you already hold the credentials in private files, give their paths at the file prompts. The commands copy their contents into this acceptance stack's private directory and mount that directory read-only in the API container.

```bash
phq_setup_managed() (
  set +x
  set -e
  umask 077
  phq_state=/var/tmp/project-hq-final-acceptance
  phq_save_key() {
    local provider="$1" src key
    read -erp "$provider private key file (Enter for hidden prompt): " src
    if [ -n "$src" ]; then
      key="$(cat -- "$src")"
    else
      read -rsp "$provider API key (hidden): " key
      printf '\n'
    fi
    [ -n "$key" ] || { printf '%s\n' "$provider key is empty." >&2; return 1; }
    printf '%s' "$key" > "$phq_state/credentials/$provider.next"
    mv -f -- "$phq_state/credentials/$provider.next" "$phq_state/credentials/$provider"
  }
  phq_save_key openai
  phq_save_key gemini
  read -rp 'OpenAI API model ID: ' phq_openai_model
  read -rp 'Gemini API model ID: ' phq_gemini_model
  phq_catalog="$(python3 -c '
import json, sys
entries = [("openai", sys.argv[1], "OpenAI"), ("gemini", sys.argv[2], "Gemini")]
if any(not model.strip() for _, model, _ in entries):
    raise SystemExit("Enter both model IDs.")
print(json.dumps([dict(id="acceptance-" + provider, provider=provider, model=model, label=label)
                  for provider, model, label in entries]))
' "$phq_openai_model" "$phq_gemini_model")"
  {
    printf 'export PROJECT_HQ_MANAGED_AI_CATALOG=%q\n' "$phq_catalog"
    printf '%s\n' 'export PROJECT_HQ_MANAGED_AI_DEFAULT=acceptance-gemini'
    printf '%s\n' 'export PROJECT_HQ_MANAGED_OPENAI_API_KEY_FILE=/run/phq-acceptance/openai'
    printf '%s\n' 'export PROJECT_HQ_MANAGED_GEMINI_API_KEY_FILE=/run/phq-acceptance/gemini'
  } > "$phq_state/providers.next"
  mv -f -- "$phq_state/providers.next" "$phq_state/providers"
)
phq_setup_managed && hq_final up -d --force-recreate --no-deps api
```

Refresh Project HQ and open a regular workspace as its owner. In **Settings → AI settings**, select **Enable external AI** and then **Save workspace AI settings** if the workspace has it switched off. The model picker should show both managed choices for owners and editors. The demo starts with external AI disabled. The selected provider receives only the description and planning instructions for a new plan. For a daily briefing it receives selected project data, tasks, milestones, and calculated metrics.

## Priority 10 live workflows

1. In an empty regular workspace, open **Projects → Plan a project**. Enter “Plan a neighbourhood bicycle repair workshop at the library in four weeks. Recruit three volunteers, confirm tools, and create a schedule for ten participants.” Choose **Managed · Gemini**, grant consent, and select **Generate plan with AI**. Repeat with **Managed · OpenAI** using a seed-library launch. For **Ollama**, use the description below. With Ollama, expect a local model label and no external consent prompt. Record the selected model ID and whether each request returned a plan.

   > Plan a library bike repair workshop in four weeks for ten participants and three volunteers. Include six concise items: two tasks, one milestone, one research item, one idea, and one proposed decision. Each item should have kind, title, and details. Use the kind values task, milestone, research, idea, decision.

2. For each result, check the project title and goal and verify the draft contains tasks, milestones, research, ideas, and proposed decisions. Before confirming, open **Projects** in another tab and confirm the new project is absent. In the draft, edit the project name and a task title, deselect one record, and choose **Confirm and create project**. Check the project tabs and Knowledge libraries for the edited and included records. Reload and check that the project appears once. Generate a separate draft and choose **Discard draft**. Check that it disappears and creates no project.
3. Open **Plan a project → Software release** and **Research project**. Review both and confirm an edited template with one excluded record. Template review works with AI disabled.
4. In each confirmed AI project, add one open task due today and one open milestone due today. Open the project's **Briefing** tab, set **Request** to **Daily briefing**, choose that project's live provider, and select **Ask Copilot**. Confirm external sharing for managed providers before sending. Verify the as-of date and due-today counts against the records. Compare the calculated facts with the generated advice. Move a date to tomorrow and request a new briefing to see the count change.
5. Press **Ctrl+K** or **Cmd+K**. Search for **New task**, use the down arrow and Enter, then exit with Esc. Search for the saved project and navigate to it. Search for the edited task title from the workspace header. Repeat at 360 × 800 using **Quick actions**.
6. On each account, choose **Account → Try sample workspace**. Check the **Demo workspace** label and **Community bike-share pilot** project. Return to each regular workspace and check its own records. Before adding any membership, open the first account's regular project URL and demo URL in the second account's profile. Expect each to be unavailable. Search for the first account's project and edited task as the second account. Expect no matches.
7. In the first account's **Settings → Manage members** panel, add the second account ID as a **Viewer**. Refresh workspaces in the second profile. The viewer should be able to read the shared project, with no new-plan, edit, or managed AI controls there. The first account's private Copilot conversations and demo should remain inaccessible. Remove the disposable membership and verify access closes again.
8. Record a project name, task status, checked checklist item, conversation title, and demo URL. Restart the stack with the commands above, reload, and sign in again if prompted. Reopen the same records and verify each saved value and workspace selection. Confirm there is still only one demo per account.

## One-session checklist for Priorities 6–10

Use the same regular workspace and projects across these checks. Mark each row after observing it.

| Done | Priority | Verify |
| --- | --- | --- |
| [ ] | 6 · Copilot | Managed Gemini and OpenAI appear without entering keys in Project HQ. Test consent, chat, model switching, one preset, regeneration, rename/search/copy, and save as Research. Import synthetic Markdown, review a proposed task, and approve only one item. Confirm another account cannot see private history. Check optional BYOK and Ollama if configured. |
| [ ] | 7 · My Tasks | Quick-add an assigned task, set priority and deadline, and check Today, Upcoming, Overdue, and Completed. Filter and sort across two projects. Add an assigned subtask and toggle a checklist item. |
| [ ] | 8 · Intelligence | Move a top-level task to Done and compare Overview and Report. Check health flags, milestone progress, recent activity, Calendar, and Timeline. Compare calculated facts with a live briefing. |
| [ ] | 9 · Knowledge Hub | Save and preview Markdown in a Research, Idea, or Decision record. Add a tag, bookmark and related record. Upload and download a small synthetic file. Search by tag, download Markdown, and confirm an owner can export the workspace ZIP. |
| [ ] | 10 · Portfolio workflow | Run the three live plans and daily briefings above. Check edit, exclusion, discard, template creation, keyboard and mobile quick actions, private demo, two-account access, and persistence after restart. |

Use the earlier guides for detailed checks on provider limits, BYOK, task roles, reports, and knowledge exports. [Managed AI](MANAGED_AI_ACCEPTANCE.md) · [My Tasks](MY_TASKS.md) · [Project Intelligence](PROJECT_INTELLIGENCE.md) · [Knowledge Hub](KNOWLEDGE_HUB.md)

Keep a simple result log with the provider, model ID, feature, and observed outcome. The earlier automated and browser runs used simulated responses. A response generated in this acceptance stack by its real Ollama container or a successfully configured managed provider counts as live. Leave credentials out of screenshots and notes.

For a new run on another machine, follow the [portable identity setup](IDENTITY.md) and add AI using the [managed and local provider setup](COPILOT.md). The acceptance wrapper above belongs to the prepared Windows/WSL sandbox.
