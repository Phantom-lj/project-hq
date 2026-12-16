# Managed AI on a Windows laptop

Use Bash in WSL from the repository root with Docker Compose available. The commands create a separate PostgreSQL sandbox and bind Project HQ, Keycloak, and Mailpit to localhost. Stop other test stacks using ports 3080, 8081, 8082, or 8025. For a new run with existing acceptance volumes, change the Compose project name below. Use the same shell and secret files when restarting a sandbox.

Create dedicated API keys with API access through the OpenAI and Gemini developer platforms. Choose compatible model IDs your API accounts can access. Enter keys at the hidden prompts. These commands write the keys to private files outside the repository and mount them read-only into the API container.

```bash
umask 077
phq_private="$(mktemp -d /var/tmp/project-hq-managed.XXXXXX)"
read -rsp 'OpenAI test API key: ' phq_input; printf '\n'
printf '%s' "$phq_input" >"$phq_private/openai"
unset phq_input
read -rsp 'Gemini test API key: ' phq_input; printf '\n'
printf '%s' "$phq_input" >"$phq_private/gemini"
unset phq_input
chmod 600 "$phq_private/openai" "$phq_private/gemini"
read -rp 'OpenAI model ID: ' phq_openai_model
read -rp 'Gemini model ID: ' phq_gemini_model
export PROJECT_HQ_MANAGED_AI_CATALOG="$(python3 -c '
import json, sys
print(json.dumps([
    {"id": "managed-openai", "provider": "openai", "model": sys.argv[1], "label": "Primary"},
    {"id": "managed-gemini", "provider": "gemini", "model": sys.argv[2], "label": "Alternative"},
]))
' "$phq_openai_model" "$phq_gemini_model")"
export PROJECT_HQ_MANAGED_AI_DEFAULT=managed-openai
export PROJECT_HQ_MANAGED_OPENAI_API_KEY_FILE=/run/secrets/phq-openai
export PROJECT_HQ_MANAGED_GEMINI_API_KEY_FILE=/run/secrets/phq-gemini
export PHQ_MANAGED_OPENAI_FILE="$phq_private/openai"
export PHQ_MANAGED_GEMINI_FILE="$phq_private/gemini"
export PROJECT_HQ_POSTGRES_PASSWORD="$(openssl rand -hex 20)"
export PROJECT_HQ_POSTGRES_URL="postgresql+psycopg://project_hq:${PROJECT_HQ_POSTGRES_PASSWORD}@db:5432/project_hq"
export PROJECT_HQ_SIGNIN_SECRET="$(openssl rand -hex 32)"
export KEYCLOAK_ADMIN_PASSWORD="$(openssl rand -hex 20)"
cat >"$phq_private/managed-compose.yml" <<'YAML'
services:
  api:
    volumes:
      - "${PHQ_MANAGED_OPENAI_FILE}:/run/secrets/phq-openai:ro"
      - "${PHQ_MANAGED_GEMINI_FILE}:/run/secrets/phq-gemini:ro"
YAML
hq_managed_acceptance() {
  docker compose --env-file /dev/null -p project-hq-managed-acceptance \
    -f docker-compose.yml -f docker-compose.postgres.yml \
    -f docker-compose.identity.yml -f docker-compose.external-ai.yml \
    -f "$phq_private/managed-compose.yml" "$@"
}
hq_managed_acceptance build
hq_managed_acceptance up -d --wait db
hq_managed_acceptance run --rm --no-deps -T api alembic upgrade head
hq_managed_acceptance up -d --wait --wait-timeout 150
hq_managed_acceptance exec -T api alembic check
```

The file paths may appear in local Docker configuration. The keys should appear only in the private files and the backend's authenticated requests to the chosen provider. Keep the WSL directory out of shared locations. Skip shell tracing when entering credentials.

## Live acceptance checks

1. Open [Project HQ](http://localhost:3080). Register a disposable user and verify it in [Mailpit](http://localhost:8025). Create a new workspace and a project with synthetic task and milestone records. Open **Copilot → Chat**. Expect the configured managed default to appear and **Send question** to require confirmation. Do not enter provider keys in Project HQ Settings.
2. Ask “What exact task and milestone are recorded for this project?” Confirm the external send. Check the answer and model label. Regenerate the last reply after a fresh confirmation and verify both versions remain visible. Start a new conversation, select the other managed model, and repeat.
3. For each provider, open **Presets** and run summary, task suggestions, priorities, and blocker analysis. Confirm each request and check that verified project facts and generated text appear separately. For each provider, draft records from a chat reply and an imported Markdown sample. Approve an edited item, discard a different draft, and confirm only the approved project record appears. Paste an instruction to delete a task in synthetic imported text and confirm it cannot delete records.
4. Rename, search, copy, and save a reply as Research. Delete the disposable conversation after confirming. Verify that its history disappears and the saved and approved records remain. With a second disposable account, verify it cannot find the first account's conversation. As a viewer in the first workspace, verify no managed choices are offered. Check desktop and 360 × 800 mobile views.
5. Send requests over the configured per-account limit to see the account limit message. For a safe provider-failure test, revoke one dedicated test key at its issuer and send a request with that provider. Expect a sanitized error. Normal project editing and the other provider should still work. Switch off external AI in Settings and check that managed sends stop while saved history remains readable.
6. In DevTools confirm provider keys are absent from the catalog, chat requests and responses, browser storage, and error messages. Inspect disposable API logs locally for accidental disclosure. Record each provider and model ID and the observed results. Keep any secret and raw diagnostic captures private.
7. Stop the sandbox with `hq_managed_acceptance stop` to keep its volumes. Revoke the dedicated test keys when finished.
