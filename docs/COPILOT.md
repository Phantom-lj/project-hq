# Project Copilot

Copilot supports free-form questions and four presets about a selected project. Owners and editors can select a configured external provider. Viewers can use Ollama when configured.

## Start a conversation

Open **Copilot → Chat**, select a project, and enter a question. Select a previous conversation from the same project's history or start a new one to choose a provider. Conversations are private to the account that started them, including within shared workspaces. Later requests send up to three recent exchanges and selected fields from the current project, tasks, milestones, ideas, research, and decisions. Chat confirms each external send. When a provider is disabled, its saved conversations remain readable.

Use **New conversation → AI model** to choose among available **Managed** models configured by the administrator, **BYOK** models using workspace keys, and **Ollama (local)**. The managed default is selected when available. A workspace owner can turn external AI off. Changing the model or question clears consent. Saved history shows the access mode and the reply's model when recorded.

Search your conversations by title and message text within the selected project. You can rename or delete your own conversations, copy a reply, or generate an alternate to the last reply. Regeneration requires fresh external consent and keeps the original reply and its proposals. **Save response to project** lets an owner or editor explicitly save the full reply as AI-labeled Research. Deleting the conversation removes its private history and proposal drafts. Project records already saved or approved are kept.

Each conversation can hold up to 50 successful exchanges. A provider error leaves the last saved exchange intact. Chat does not update project records. Deleting a project also removes its conversations. Open **Presets** to use the original summary, task suggestions, priorities, and blockers.

Open a project's **Briefing** tab or choose **Project briefing** or **Analyze project risks** under Presets. These requests use calculated progress, dated health flags, and selected task and milestone fields from the authorized project. The response shows calculated facts separately from generated recommendations. External requests require consent. [Project intelligence verification](PROJECT_INTELLIGENCE.md)

## Review and approve record proposals

Owners and editors can choose **Draft record proposals** under a chat reply. This asks the same provider to extract structured suggestions from the reply. For an external provider, Project HQ asks before sending that reply again. Drafting leaves project records untouched.

Choose a destination project, edit the proposed titles and details, and check the individual changes to include. Each proposal can create a new record or update the title and details of an existing record of that type in the destination. The current title and details are shown when updating. New proposed decisions save with no chosen option. Project plans and reports use linked Research records.

**Approve selected changes** saves the checked items together. A rejected item leaves the batch unsaved. The server detects stale update previews and matching titles within the same record type and destination. Retrying a successful approval returns its original receipt. **Discard proposal** closes the draft without saving records. The approval receipt and workspace activity record link the changes to the source reply.

## Import plain text or Markdown

Owners and editors can open **Copilot → Import**, select a project, choose a format, and paste up to 16,000 UTF-8 bytes. **Save original** stores the submitted content as a linked Research record and works with every AI provider disabled. Markdown is shown as literal text, so links, images, and HTML are never executed by the import preview.

To turn the saved content into records, choose a configured provider and select **Draft record proposals**. External providers receive the saved content only after a separate confirmation. You can reopen your saved import and use the same review and approval controls as chat proposals. Discarding a draft leaves the original Research record intact.

## Start the model

Use the [local identity sandbox](IDENTITY.md) environment and its Bash session. Run the following from the repository root. Keep the same Compose project name and credentials if the sandbox already exists.

```bash
hq_copilot() { hq_identity -f docker-compose.copilot.yml "$@"; }

# Download the default local model into the sandbox's model volume once.
hq_copilot run --rm --no-deps ollama-download

# Run the database setup in the identity guide first if this is a new sandbox.
hq_copilot up -d --build --wait
```

Open [Project HQ](http://localhost:3080), sign in, select a workspace, and choose **Copilot**. Pick a project and a request. **Recorded facts** come directly from the database. **AI response** is generated text, and **Context used** shows which project and task records informed the response. The first answer can take longer on CPU while the model loads. The default Qwen 2.5 1.5B model download is about 986 MB, in addition to the Ollama container image. The existing app still starts with the identity Compose files alone, with Copilot turned off. [Model details](https://ollama.com/library/qwen2.5) · [Ollama Docker documentation](https://docs.ollama.com/docker)

Run `hq_copilot stop` to stop the sandbox while keeping its volumes. Set `PROJECT_HQ_COPILOT_MODEL` before downloading and starting if you want to use a different compatible local Ollama model.

## Provider interface

Copilot builds the prompt after checking access and passes it to a small text generation interface. The Ollama adapter translates that request into Ollama's HTTP format and returns text or a standard error. The existing model setting and the four presets use the same setup as before.

## Workspace AI settings

Use the [live acceptance procedure](AI_ACCEPTANCE.md) to verify both external providers in a separate local sandbox.

Workspace owners can open **Settings → AI settings** to configure an Ollama, OpenAI, or Gemini model. Save the provider configuration before selecting it as the workspace default. For cloud providers, enter an API key, then use **Test saved connection** to send a synthetic prompt without any project data. You can replace a saved key by entering a new one, keep it by leaving the field blank, or remove it. Only the configured status is returned to the browser.

For a disposable sandbox, generate the encryption key once and supply it to the API using the external AI Compose override. Keep the same encryption key when restarting with the same database. Store it separately from the database and outside Git. Losing it means re-entering saved provider credentials.

```bash
export PROJECT_HQ_AI_ENCRYPTION_KEY="$(openssl rand -base64 32 | tr '+/' '-_')"
hq_identity -f docker-compose.external-ai.yml build api
hq_identity -f docker-compose.external-ai.yml run --rm --no-deps -T api alembic upgrade head
hq_identity -f docker-compose.external-ai.yml up -d --wait
```

Start the sandbox database first. Include the local Ollama override in these commands if you also use Ollama. Use the owner settings to enable external AI for routine Copilot requests. Owners and editors must confirm each external send in Copilot. Viewers can continue to use configured local Ollama. Disabling external AI takes effect on the next request. Removing a key deletes Project HQ's saved copy. To invalidate the key itself, revoke it in the provider's developer console.

## Managed AI setup

Administrators can add a Managed catalog independently of workspace keys. The backend reads `PROJECT_HQ_MANAGED_AI_CATALOG` as a JSON array. Each entry has an `id`, a `provider` of `openai` or `gemini`, a provider `model` ID and a user-facing `label`. Use unique IDs and keep their provider and model stable. Set `PROJECT_HQ_MANAGED_AI_DEFAULT` to a catalog ID.

Supply the administrator's key in an API-only secret file. Set `PROJECT_HQ_MANAGED_OPENAI_API_KEY_FILE` or `PROJECT_HQ_MANAGED_GEMINI_API_KEY_FILE` to the path as seen by the API. For Compose, use the external AI override and mount the secret file read-only into the API service through an operator-local override. The file itself should live outside the checkout. For an API started directly, the corresponding variables without `_FILE` are supported when injected by the operator's runtime. Existing workspace key storage and the older preview configuration use separate settings.

With a configured catalog, workspaces without a saved AI policy can use managed AI after confirming each external request. An explicit workspace setting takes precedence. Owners can turn external AI off in **Settings → AI settings**. Managed models work without Ollama or a workspace key. [Laptop setup and acceptance steps](MANAGED_AI_ACCEPTANCE.md)

Use a signed-in owner or editor session and the normal `X-Workspace-ID` header. Send the configured web Origin on write requests.

1. Call `GET /api/copilot/chat/managed-models` to get eligible choices and the default. An invalid catalog or a missing provider key leaves the affected choices unavailable.
2. Call `POST /api/copilot/chat/projects/{project_id}/threads` with `{"managed_model_id":"your-catalog-id"}`. The normal `{"provider":"ollama"}` and workspace-key chat requests continue to work.
3. Send a question to `POST /api/copilot/chat/projects/{project_id}/threads/{thread_id}/turns` with `question`, `expected_turn` starting at zero, and `allow_external: true` after disclosure and confirmation. Replies include the model used. The thread stays readable when its model is no longer offered. Start a fresh thread to select a different model.
4. List both managed and existing threads by passing `?include_managed=true` to the project threads endpoint. In Presets or Import, the browser sends the same catalog ID with that feature's request. To draft records from a managed chat reply, the API uses the thread's pinned model and requires separate confirmation to send the reply.

Managed AI defaults to six requests per minute per account, 60 requests per minute across the API process, one concurrent request per account, and two concurrent requests across the process. Configure the limits with `PROJECT_HQ_MANAGED_AI_REQUESTS_PER_MINUTE`, `PROJECT_HQ_MANAGED_AI_TOTAL_REQUESTS_PER_MINUTE`, and `PROJECT_HQ_MANAGED_AI_MAX_CONCURRENT`. These apply across all managed modes, projects, and models. They reset on process restart. Existing external input, output token, and timeout limits apply, and managed replies over 32,000 UTF-8 bytes are rejected. Managed and BYOK have separate usage gates.

## Server environment preview from Sprint 5B

For a workspace with no saved AI settings, the earlier API-only environment configuration still works. External calls under that configuration require a server-side opt-in for one workspace plus an explicit provider in the request. Once an owner saves workspace AI settings, those settings take precedence.

In the same Bash session as the local identity sandbox, create and open a disposable project and use the `workspace` ID from its URL. Here is the OpenAI setup. For Gemini, use `PROJECT_HQ_GEMINI_MODEL` and `PROJECT_HQ_GEMINI_API_KEY` with a Gemini Developer API key instead. Set a model ID your API account can access.

```bash
export PROJECT_HQ_EXTERNAL_AI_ENABLED=1
export PROJECT_HQ_EXTERNAL_AI_WORKSPACE_ID='your-disposable-workspace-id'
export PROJECT_HQ_OPENAI_MODEL='your-openai-model-id'
read -rsp 'OpenAI API key: ' PROJECT_HQ_OPENAI_API_KEY; printf '\n'
export PROJECT_HQ_OPENAI_API_KEY
hq_identity -f docker-compose.external-ai.yml up -d --build --wait api
unset PROJECT_HQ_OPENAI_API_KEY
```

Include both override files when recreating the API if you also run Ollama. Keys are passed only to the API container, though a local Docker administrator can inspect its environment. Enter keys again when recreating that container. API access and billing are managed through the provider's developer platform. [OpenAI API billing](https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform) · [Gemini API billing](https://aistudio.google.com/docs/billing)

The signed-in request is `POST /api/copilot/ask` with the usual session cookie, origin, and `X-Workspace-ID` header. Omit the `external_provider` field to use Ollama.

```json
{"project_id":"your-disposable-project-id","intent":"summary","external_provider":"openai"}
```

The optional server settings `PROJECT_HQ_EXTERNAL_AI_TIMEOUT_SECONDS`, `PROJECT_HQ_EXTERNAL_AI_REQUESTS_PER_MINUTE`, and `PROJECT_HQ_EXTERNAL_AI_MAX_OUTPUT_TOKENS` default to 30 seconds, 6 requests, and 1,024 output tokens. Each provider allows one in-flight request per server process. The burst counter resets when the process restarts. Set provider-side quotas or billing limits separately.

To disable external AI and remove keys from the running API, set `PROJECT_HQ_EXTERNAL_AI_ENABLED=0`, unset both provider key variables, and recreate the API with the same Compose files. OpenAI requests set `store: false`. External providers still apply their own data policies. [OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data) · [Gemini terms](https://aistudio.google.com/docs/terms)

## How the request works

The server checks your session, request origin, workspace membership, and project ID before reading data. For a summary the model receives the project name and description, and the app displays the recorded next action directly from the database when present. The other requests use up to 16 tasks from that project, with open and blocked tasks first. The server chooses fields relevant to each request, such as due dates and priorities when ranking tasks. It omits account identifiers, assignee names, and document links.

The download container connects to the model registry during setup. The separate inference container has no published port and runs on an internal Docker network with cloud features disabled. Presets send one request per answer and do not write to chat history. Both modes display answers as plain text and give the model no tools. Review suggestions before acting on them. Document retrieval and autonomous actions remain deferred. [Ollama local-only settings](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features)
