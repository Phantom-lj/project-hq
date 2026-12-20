# Project HQ architecture

## Two runtime modes

The full application renders the workspace in Next.js and sends requests to FastAPI. FastAPI validates input with Pydantic and uses a per-request SQLAlchemy session. Workspace, project, view, and tab are represented in URL query parameters, which support deep links and browser history.

The portfolio build exports the same interface as static files. A browser-only adapter reads and writes synthetic workspace data in browser storage. The hosted Copilot simulator uses those records and deterministic rules. The build clears the API URL and needs no backend or identity service. [Portfolio configuration](PORTFOLIO_DEPLOYMENT.md)

## Records and persistence

Projects group tasks, milestones, ideas, research, decisions, and activity. Tasks support assignments, a level of subtasks, and checklists. Progress and health are derived from saved records. Knowledge features include Markdown, bookmarks, related records, restricted attachments, and scoped exports. Exports omit credentials, sessions, conversation history, and personal bookmarks.

The full app uses the same SQLAlchemy models with SQLite and PostgreSQL. FastAPI and Alembic read `DATABASE_URL`; FastAPI checks the schema revision at startup. Migration `0001` establishes the original record schema. Revisions through `0013` add identity, workspaces, AI settings and history, project intelligence, knowledge, and portfolio planning features. Fresh databases start empty. A private example workspace in signed-in mode is created only when an account opts in. [Setup and migration commands](LOCAL_SETUP.md)

## Identity and access

Keycloak authenticates the user through OpenID Connect. FastAPI binds the callback to the browser, exchanges the authorization code with PKCE, and validates the token and verified email. It stores a hash of the application session identifier in PostgreSQL and places the session identifier in an HttpOnly cookie. Logout and provider revocation invalidate matching sessions.

On each workspace request the API checks session and membership and scopes its data access to the verified workspace. Owner, editor, and viewer roles restrict operations. Writes enforce origin checks in signed-in mode. Conversations, drafts, bookmarks, and private demos also apply account ownership where applicable. Legacy single-user mode serves local rows without a workspace.

## AI request and approval

1. The API checks workspace and project access, then selects a bounded set of relevant fields.
2. A provider adapter handles managed OpenAI or Gemini, workspace-supplied keys, or local Ollama. Operator-managed keys stay on the backend and saved workspace keys are encrypted. External sends require explicit consent. Managed usage limits apply per API process.
3. The response separates generated advice from recorded facts where applicable. Chat history is scoped by account and project. The model cannot write directly to the database.
4. Proposals and project plans open for review. Users can change fields, exclude items, and explicitly confirm the destination. The server validates the selected changes, uses the ordinary authorized write services, and records a receipt to prevent duplicate approval. Templates use the same review flow without an AI send.

Text and Markdown imports can save the source as a project record without contacting a provider. Creating a proposal from that content is a separate action. [Provider setup](LOCAL_SETUP.md#optional-ai)

## Optional legacy Notion sync

Manual sync is available in single-user mode. FastAPI talks to Notion and pairs pages with local records through `NotionSyncMap` and the `Project HQ ID` property. It compares edit timestamps, reports conflicts, and uses the Notion value when both sides changed since the last sync. Sync never deletes Notion pages. [Integration setup](LOCAL_SETUP.md#optional-notion-sync)

## Environment boundary

The signed-in sandbox is intended for local use. Its default configuration uses loopback HTTP, Keycloak development mode, and Mailpit. Production HTTPS, external email, backup and restore procedures, and distributed AI usage controls are separate concerns. [Roadmap](ROADMAP.md)
