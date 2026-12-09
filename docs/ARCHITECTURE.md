# Architecture — Project HQ v0.4

## Current implementation

Next.js UI → FastAPI → SQLAlchemy models/services → SQLite local persistence.

Core domains: Projects, Tasks, Ideas, Research, Decisions, Milestones, Activity, and Notion sync mappings.

The frontend never talks directly to Notion. The backend uses the Notion REST API with the current data-source endpoints (`Notion-Version: 2026-03-11`). Each configured Notion data source is mapped to one local entity type.

## Notion sync policy

- Notion pages and local records are linked through `NotionSyncMap` and a `Project HQ ID` property.
- Local edits to mapped records are pushed when the local update timestamp is newer than the last sync and the Notion page has not changed since that sync.
- Notion edits are pulled when the page timestamp is newer than the last sync.
- If both sides changed, the conflict is reported and Notion values win for that sync.
- Sync is manual; it does not delete Notion pages or run in the background.

## Production target

Next.js → FastAPI → domain services → repository interfaces → PostgreSQL, with Notion as an external integration. Add authentication, workspace RBAC, background workers, vector retrieval, object storage, formal tests, backups, and observability before public launch.
