# Project HQ v0.3 — Real Notion integration setup

Project HQ talks to the Notion REST API from the FastAPI backend. The token stays in the backend. Mapped records sync in both directions using edit timestamps. If both sides changed since the last sync, Notion wins and the conflict is reported. Project HQ stores records and Notion mappings in its configured database.

## 1. Create and share the integration

1. Open Notion's integrations page and create an internal integration for your workspace.
2. Enable read content, update content, and insert content capabilities.
3. Copy the integration's secret into the root `.env` file as `NOTION_TOKEN=secret_...`.
4. Open each database you want Project HQ to use, open its `•••` menu / connections, and add the integration. Merely having a database ID is not enough; the integration must be shared with it.
5. Copy the **data source ID** for the table into the matching environment variable below. With the current Notion API, database IDs and data source IDs are different. Open the database, manage its data sources, and copy the ID for the actual table you want Project HQ to sync.

```dotenv
NOTION_TOKEN=secret_your_real_token
NOTION_PROJECTS_DATA_SOURCE_ID=your_projects_data_source_id
NOTION_TASKS_DATA_SOURCE_ID=your_tasks_data_source_id
NOTION_IDEAS_DATA_SOURCE_ID=your_ideas_data_source_id
NOTION_RESEARCH_DATA_SOURCE_ID=your_research_data_source_id
NOTION_DECISIONS_DATA_SOURCE_ID=your_decisions_data_source_id
NOTION_MILESTONES_DATA_SOURCE_ID=your_milestones_data_source_id
```

Restart the backend after editing `.env`. With Docker Compose, restart/rebuild the API service so it receives the environment.

## 2. Required database properties

Use the property names exactly as shown (Notion property names are case-sensitive in this adapter). Each database needs a rich-text property named `Project HQ ID`. The adapter writes this ID to keep stable local-to-Notion mappings. The adapter targets the Notion data-source API (`Notion-Version: 2026-03-11`). Use the specified title property name for each database.

### Projects database

| Property | Notion type | Options / notes |
|---|---|---|
| `Name` | Title | Required title property |
| `Project HQ ID` | Rich text | Required sync ID |
| `Description` | Rich text | |
| `Status` | Select | `planning`, `active`, `blocked`, `paused`, `completed` |
| `Priority` | Select | `P0`, `P1`, `P2`, `P3` |
| `Progress` | Number | 0–100 |
| `Area` | Rich text | |
| `Next Action` | Rich text | |
| `Target Date` | Date | |
| `Documents Url` | URL | Optional project folder/brief link |

### Tasks database

| Property | Notion type | Options / notes |
|---|---|---|
| `Title` | Title | Required title property |
| `Project HQ ID` | Rich text | Required sync ID |
| `Project` | Rich text | Project name; used when importing a task without a mapping |
| `Description` | Rich text | |
| `Status` | Select | `Backlog`, `Todo`, `In Progress`, `Blocked`, `Review`, `Done` |
| `Priority` | Select | `P0`, `P1`, `P2`, `P3` |
| `Assignee` | Rich text | |
| `Due Date` | Date | |
| `Depends On` | Rich text | Comma-separated Project HQ task IDs |
| `Document Url` | URL | Optional specification or evidence link |

### Ideas database

`Title` (Title), `Project HQ ID` (Rich text), `Description` (Rich text), `Category` (Rich text), `Status` (Select: `Inbox`, `Evaluating`, `Accepted`, `Rejected`, `Converted`, `Archived`), `Impact` (Number), `Effort` (Number).

### Research database

`Title` (Title), `Project HQ ID` (Rich text), `Url` (URL), `Kind` (Select: `Paper`, `Article`, `Dataset`, `Documentation`, `Patent`, `Report`, `Technology`), `Summary` (Rich text), `Tags` (Rich text).

### Decisions database

`Title` (Title), `Project HQ ID` (Rich text), `Context` (Rich text), `Chosen Option` (Rich text), `Rationale` (Rich text).

### Milestones database

`Title` (Title), `Project HQ ID` (Rich text), `Due Date` (Date), `Status` (Select: `Planned`, `In Progress`, `At Risk`, `Done`), `Description` (Rich text).

**Important:** Create all select options before syncing. For an existing database, the title property may already be named `Name`; either rename it to the specified title name or update the adapter mapping to match. The initial sync will push local seed records into empty configured databases. When an existing Notion page matches a local record by `Project HQ ID` or title, the Notion fields update the local record and a mapping is stored. Review your database and back it up before the first sync.

## 3. Run sync

1. Start the API and web app.
2. Open Project HQ → Settings.
3. Confirm the Notion token and configured database count.
4. Click **Sync all configured databases**. Only databases with IDs configured are attempted; others are skipped.
5. Read the result message and inspect the API at `http://localhost:8000/docs` if a Notion API error is reported.

Endpoints:

- `GET /api/integrations/notion/status`
- `POST /api/integrations/notion/sync/projects` (also `tasks`, `ideas`, `research`, `decisions`, `milestones`)
- `POST /api/integrations/notion/sync-all`

## Sync behavior and limitations

- One Notion database per entity type is supported.
- Existing mapped pages are pulled into Project HQ's database. Local records with no mapping are created in Notion.
- Mapped records sync in both directions when edit timestamps indicate which side changed. If both local and Notion changed since the last sync, Notion wins and the conflict is reported; review that result before continuing.
- Sync is manual in this release. No background polling or webhooks are configured.
- Project-to-task relation is represented as a `Project` rich-text name, not a Notion relation property. Tasks imported without an existing mapping are attached to a local project with a matching name; if none matches, the first local project is used.
- A failed property/schema mapping is returned as an error; fix the Notion property type/name and retry. The integration never deletes pages from Notion as part of sync.
