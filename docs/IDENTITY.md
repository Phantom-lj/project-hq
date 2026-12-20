# Local Keycloak identity sandbox

The sandbox runs Project HQ, PostgreSQL, Keycloak, and Mailpit on your computer. It has its own Compose project and PostgreSQL volume. It mounts no SQLite database. The browser uses the loopback URLs below. PostgreSQL and Mailpit's SMTP port stay inside the Compose network.

## Start the sandbox

From this repository in a Bash shell, such as Ubuntu in WSL, run these commands with a working Docker Compose installation. The commands below generate credentials for a new disposable project. Keep the same values in a private file outside Git if you plan to restart the same project. Use existing settings when resuming an existing volume. The signed-in sandbox uses ports 3080, 8081, 8082, and 8025 on localhost.

```bash
export PROJECT_HQ_POSTGRES_PASSWORD="$(openssl rand -hex 20)"
export PROJECT_HQ_POSTGRES_URL="postgresql+psycopg://project_hq:${PROJECT_HQ_POSTGRES_PASSWORD}@db:5432/project_hq"
export PROJECT_HQ_SIGNIN_SECRET="$(openssl rand -hex 32)"
export KEYCLOAK_ADMIN_PASSWORD="$(openssl rand -hex 20)"
export PHQ_COMPOSE_PROJECT=project-hq-identity

hq_identity() {
  docker compose --env-file /dev/null -p "${PHQ_COMPOSE_PROJECT:-project-hq-identity}" \
    -f docker-compose.yml -f docker-compose.postgres.yml \
    -f docker-compose.identity.yml "$@"
}

hq_identity build
hq_identity up -d --wait db
hq_identity run --rm --no-deps -T api python -m alembic upgrade head
hq_identity up -d --wait --wait-timeout 160
hq_identity exec -T api python -m alembic current
hq_identity exec -T api python -m alembic check
```

Wait until the [Keycloak discovery endpoint](http://localhost:8081/realms/project-hq/.well-known/openid-configuration) returns JSON. The database revision should report `0013 (head)`. Use `hq_identity stop` to stop the sandbox and retain its volumes. Keep any saved sandbox credentials outside Git. Use a fresh Compose project name to start with fresh volumes.

The app listens on [localhost:3080](http://localhost:3080), Mailpit on [localhost:8025](http://localhost:8025), and workspace health on [localhost:8082/api/health](http://localhost:8082/api/health). Health requires a signed-in session and selected workspace. For managed AI and Ollama setup and the restart checklist, see the [final acceptance guide](FINAL_ACCEPTANCE.md).

New sandboxes import the Project HQ login theme. To enable the theme in an already initialized local realm, restart the identity stack with the current Compose file, open the Keycloak Admin Console, select the **Project HQ** realm, and set **Realm settings → Themes → Login theme** to **project-hq**. This retains existing realm accounts and sessions. Theme caching is disabled in the local development Compose file so edits are visible during review. [Batch 02 screenshots and verification](UI_REDESIGN_PROGRESS.md)

## Try a disposable account

1. Open [Project HQ](http://localhost:3080). Choose **Get started** to open Keycloak registration, or **Sign in** for an existing account. Register with a disposable address, such as `local-tester@example.test`.
2. Open [Mailpit](http://localhost:8025) and follow the verification link from the local message. Finish setting the test password if Keycloak prompts you. Open **Account** on the Project HQ page to see the verified email after sign-in.
3. Refresh the page. The session should still be present. Select **Sign out** under **Account** and confirm the prompt on the Keycloak page if it appears.
4. Start sign-in again, choose **Forgot password**, and follow the recovery link from Mailpit. Set a new disposable password and sign in again.

## How the session works

When the browser starts sign-in, FastAPI sets a short-lived signed cookie to bind the callback to that browser. The authorization code uses PKCE, which makes the code useful only to the caller that started the flow. Keycloak handles credentials and returns a code. FastAPI exchanges that code for a token and checks Keycloak's signature, issuer, audience, expiration, nonce, and verified email.

FastAPI issues an eight-hour Project HQ session cookie. PostgreSQL stores the cookie's hash alongside the verified identity and expiration time. FastAPI checks the hash on session and project-data requests. Sign-out deletes the local session, then sends the browser to Keycloak to finish signing out. A signed Keycloak back-channel logout can also invalidate the matching local sessions. A valid session identifies the account, and a separate [workspace authorization check](WORKSPACES.md) controls access to project data.

This sandbox uses Keycloak's development profile, loopback HTTP, and a local mail catcher. HTTP cookies in this sandbox are HttpOnly and SameSite=Lax. HTTPS configuration sets the Secure flag. The original local single-user mode uses its existing configuration and database. If you later update that installation with this code, review and run the database migration explicitly before starting the updated API.
