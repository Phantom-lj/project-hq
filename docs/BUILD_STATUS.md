# Build status — v0.4.1

## Verified in this release
- Python compileall passed.
- Automated FastAPI lifecycle test passed: empty startup, project CRUD, creation/edit/deletion of all five related record types, invalid project reference rejection, linked-record deletion protection, search and Notion status, persistence across application lifespans, no reseeding after deletion.
- Original uploaded ZIP retained; distribution excludes original database, environment secrets and generated dependencies/builds.

## Pending / blockers
- npm offline install failed due to missing cached dependency; online install did not complete within the execution window. Full Next.js build and browser tests are not verified.
- Docker CLI unavailable; Docker build/start not verified.
- Live Notion sync, comprehensive regression tests, dependency validation and frontend/backend modularization remain pending.
- No authentication or tenant isolation; local use only. Existing Notion mappings and remote records are not deleted by local project deletion; sync may reimport remote records.
