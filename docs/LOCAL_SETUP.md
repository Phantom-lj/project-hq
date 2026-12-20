# Run Project HQ locally

Choose **SQLite single-user** for the quickest development setup or **PostgreSQL + Keycloak** to exercise accounts and workspace roles. Both start with an empty database. Use the [static portfolio guide](PORTFOLIO_DEPLOYMENT.md#preview-locally) for the browser-only demo.

## SQLite single-user

Use Docker with Compose from the repository root. The example project name keeps this data separate from other checkouts.

```bash
docker compose -p project-hq-local build
docker compose -p project-hq-local run --rm api python -m alembic upgrade head
docker compose -p project-hq-local up -d
```

Open [Project HQ](http://localhost:3000/) or [the API reference](http://localhost:8000/docs). Use `docker compose -p project-hq-local stop` to retain the database volume.

For development without Docker, use Python 3.12 and Node.js 22. Copy the [environment example](../.env.example) to a private root `.env`. Create a virtual environment under `backend`, install `requirements.txt`, and run these commands from `backend` with that environment active:

```bash
python -m pip install -r requirements.txt
python -m alembic upgrade head
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

In a second terminal, run `npm ci` and `npm run dev` from `apps/web`. Relative SQLite paths resolve from the backend working directory.

## PostgreSQL and Keycloak

Use Bash with Docker Compose and OpenSSL. The commands generate settings for a **new** local stack. Store its settings privately if you will restart it. Reuse the original secrets and database password for an existing stack.

```bash
export PROJECT_HQ_POSTGRES_PASSWORD="$(openssl rand -hex 20)"
export PROJECT_HQ_POSTGRES_URL="postgresql+psycopg://project_hq:${PROJECT_HQ_POSTGRES_PASSWORD}@db:5432/project_hq"
export PROJECT_HQ_SIGNIN_SECRET="$(openssl rand -hex 32)"
export KEYCLOAK_ADMIN_PASSWORD="$(openssl rand -hex 20)"
export PHQ_COMPOSE_PROJECT=project-hq-identity

hq_identity() {
  docker compose --env-file /dev/null -p "$PHQ_COMPOSE_PROJECT" \
    -f docker-compose.yml -f docker-compose.postgres.yml \
    -f docker-compose.identity.yml "$@"
}

hq_identity build
hq_identity up -d --wait db
hq_identity run --rm --no-deps -T api python -m alembic upgrade head
hq_identity up -d --wait --wait-timeout 160
hq_identity exec -T api python -m alembic current
```

Open [Project HQ](http://localhost:3080/), register a disposable account, and verify it in [Mailpit](http://localhost:8025/). The [Keycloak discovery URL](http://localhost:8081/realms/project-hq/.well-known/openid-configuration) shows whether the realm is ready. API health uses port 8082 and requires a session and workspace. The expected migration revision is `0013 (head)`. Use `hq_identity stop` to retain the volumes.

A fresh realm imports the Project HQ login theme. To enable the theme on an existing local realm, select **project-hq** under **Realm settings → Themes → Login theme**. Keep the current realm and users.

## Optional AI

Choose one or more modes in the signed-in sandbox.

| Mode | Setup |
| --- | --- |
| Local Ollama | Extend the identity stack with `docker-compose.copilot.yml`. Run `hq_identity -f docker-compose.copilot.yml run --rm --no-deps ollama-download`, then `hq_identity -f docker-compose.copilot.yml up -d --wait`. Default model is `qwen2.5:1.5b`. |
| Workspace key | Set `PROJECT_HQ_AI_ENCRYPTION_KEY` once using `openssl rand -base64 32 \| tr '+/' '-_'` and add `docker-compose.external-ai.yml`. With the database started, run `hq_identity -f docker-compose.external-ai.yml up -d --wait`. In **Settings → AI settings**, an owner can save an OpenAI or Gemini model and key, enable external requests, and test the saved connection with a synthetic prompt. |
| Managed catalog | With the external AI override, set `PROJECT_HQ_MANAGED_AI_CATALOG` to a JSON array of entries with `id`, `provider` (`openai` or `gemini`), `model`, and `label`. Set `PROJECT_HQ_MANAGED_AI_DEFAULT` to a catalog ID if desired. Mount operator-owned secret files read-only into the API using a private Compose override and set `PROJECT_HQ_MANAGED_OPENAI_API_KEY_FILE` or `PROJECT_HQ_MANAGED_GEMINI_API_KEY_FILE` to the corresponding container path. |

Include both override files when using Ollama and an external mode together. Keep encryption keys and provider credentials outside Git and out of frontend variables. Reuse the same encryption key when restarting a database with saved workspace credentials. The legacy API-only configuration remains available through the variables in the [external AI override](../docker-compose.external-ai.yml). Removing a saved API key removes Project HQ’s copy. Revoke the key with the provider to invalidate it.

## Adopt an existing SQLite database

Stop the API and back up the database first. Keep `DATABASE_URL` pointing at the intended SQLite file. If the existing schema has never been versioned, run the validated baseline stamp before upgrading:

```bash
python -m alembic -x validate_legacy_sqlite=1 stamp 0001
python -m alembic upgrade head
python -m alembic current
```

Run from `backend` for a direct installation. For a Compose SQLite volume, prefix each command with the same project's `docker compose run --rm api`. If the validation rejects the database, inspect a backup copy before proceeding. Switching to PostgreSQL uses separate storage. Moving data between engines is a separate operation. Use a pre-upgrade backup for rollback because downgrade operations can drop tables.

## Optional Notion sync

Use only in single-user mode. Create a Notion integration with read, update, and insert access. Share the selected databases with it, then populate `NOTION_TOKEN` and the corresponding `NOTION_*_DATA_SOURCE_ID` fields in your private root `.env`. The data source ID identifies the table and can differ from its database ID.

Each configured table needs a `Title` title property and a `Project HQ ID` rich-text property. The optional columns and their types are defined in the [Notion adapter](../backend/app/notion_sync.py). Create its select options before syncing. Use **Settings → Sync configured databases**. Back up data before the first sync and review any reported conflicts. [Sync policy](ARCHITECTURE.md#optional-legacy-notion-sync)
