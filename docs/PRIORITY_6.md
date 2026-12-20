# Priority 6 — Managed AI and Copilot usability

Project HQ is a portfolio project for placements and internships. This milestone should demonstrate a working AI product, backend authorization, safe credential handling, and measurable usage limits. The existing full launch checklist remains a backlog for a different scale of operation.

The sections below record the original design. The final implementation defaults to Managed when configured and an explicit workspace policy allows external AI or no policy has been saved. It also implements regeneration as a separate reply that preserves the original and its approval history. See the [current user guide](COPILOT.md), [build evidence](BUILD_STATUS.md#priority-6--managed-ai-and-conversation-management), and [live acceptance steps](MANAGED_AI_ACCEPTANCE.md).

## Current Copilot

| Capability | Current behavior | Proposed work |
| --- | --- | --- |
| New conversations and history | New threads and saved exchanges are private to the account and selected project. | Keep both. |
| Rename, delete, and search | The selector lists the provider and timestamp. There are no rename, delete, or search controls. | Add rename and project-scoped search by title and conversation text. Add confirmed deletion after checking proposal and receipt retention. |
| Regenerate replies | Reload fetches saved history. It does not call the model. | Consider a separate retry action later that preserves prior answers and linked approvals. |
| Copy replies | No dedicated copy action. | Add Copy response with accessible success feedback. |
| Save replies to records | Owners and editors can draft structured proposals and edit, discard, or explicitly approve them. | Reuse the approval flow and receipts. |
| Model selection | A new thread can select a configured provider, with one configured model per provider. Saved threads keep their provider. Older turns have no historical model ID. | Select from a managed catalog for new threads. Show the mode, provider, and model. |
| Loading, errors, and quotas | Chat has loading and status messages. The API distinguishes upstream quota exhaustion from a generic local input, rate, or concurrency limit. | Give separate feedback for account limits, concurrent requests, provider quota, and provider unavailability. |

## Managed AI architecture

Keep the existing Ollama, OpenAI, and Gemini adapters. Add server-side configuration and one resolver that maps a selection to an adapter and model after the usual session, role, workspace, and project checks. Offer three clearly labeled options.

- **Managed** uses an operator-configured OpenAI or Gemini credential. A signed-in owner or editor can use it in an authorized workspace without entering a key. Keep the existing owner/editor external access boundary and workspace opt-out. An owner can enable external AI and acknowledge the disclosure once in workspace setup, then each external send still requires confirmation. Viewers retain their current local-only access.
- **Custom** uses the workspace's existing encrypted BYOK configuration. Keep owner-only credential management and separate managed and custom entries even if they use the same model.
- **Local** uses configured Ollama. It remains optional and available without cloud credentials.

Use stable catalog IDs with a provider, model ID, and display label for configured managed choices. The frontend receives only eligible choices and the resolved default. The deployment default applies when eligible and existing workspace preferences continue to work. Preserve existing custom and local threads, approved records, and proposal receipts. Store the selected managed catalog ID and record the actual model on successful new turns so the interface can label history accurately. If a model is retired, leave its history readable and require an explicit new choice before another send. Avoid silent provider or mode changes.

## Credentials and usage protection

The application administrator supplies managed credentials through backend runtime secrets, such as files mounted into the API container. Keep model IDs, default selection, and limit settings separate from secrets. Rotate credentials through backend configuration and a restart. Do not forward the keys to browser builds, provider lists, API responses, or logs. Keep the existing encrypted storage for custom keys. Return safe errors for invalid configuration and upstream failures, and disable any choice whose configuration is missing.

Use the verified account ID for a rolling per-user limit across workspaces and managed models. Start with a configurable request cap, one managed request in flight per user, and an application-wide concurrency cap. Count each outbound managed generation attempt, including chat, presets, reply proposals, and import extraction. Claim slots atomically before sending and release them in a finally block. Reuse existing timeouts and input and output caps. An in-memory implementation is sufficient for the single API process used by the local portfolio app. It resets on restart and independent workers would each have their own counters. If the demonstration ever runs across multiple processes, move enforcement to shared storage before enabling managed access there. Configure provider-side quota or spend controls separately.

## Changes and implementation sequence

1. Add backend settings, secret loading, the allowlisted catalog and eligibility resolver. Extend provider discovery and thread metadata without changing existing route authorization or record ownership. Migrate only the fields needed to associate choices with managed conversations and new turns.
2. Add and test per-account and application-wide limits. Route enabled managed generation through the shared guard while retaining custom and local behavior. Reuse authorized context builders, provider adapters, external consent, normalized errors and the existing proposal approval service.
3. Connect the catalog to Copilot. Show mode, model, external disclosure and actionable errors. Keep custom key management in advanced Settings. Expose a consistent selection in the existing chat, presets and import flows.
4. Add Copy response, then scoped rename and search. Review how deletion affects pending drafts, approved records, and audit history before implementing it. Defer regeneration until its relationship with proposals and prior answers is defined.
5. Run regression and browser tests with disposable accounts. Exercise combined load and failure scenarios, then smoke-test the operator-configured OpenAI and Gemini paths.

## Acceptance criteria

- A signed-in owner or editor in an opted-in workspace can use a configured managed provider without supplying a personal key. The default and alternate managed models work. Local and custom paths still pass their regressions.
- Missing or retired configuration is handled visibly. A user can distinguish a temporary outage, provider quota exhaustion, account rate limits, and an in-flight request. Core project management still works after any provider failure.
- Anonymous users, viewers, and accounts outside the workspace cannot bypass server checks. The selected project, conversation owner, and workspace determine context and history on every request.
- Every external path discloses what data goes out and requires consent before sending. Only explicitly approved proposals change records. Repeated approvals remain safe.
- Changing workspaces or models cannot bypass per-user limits. Concurrent requests respect the user and server caps, and slots are freed after failures. No managed key appears in API responses, browser state, or logs during successful or failed requests.
- New model labels and the approved conversation controls work on desktop and mobile. Existing conversations, project records, and receipts survive migration.
