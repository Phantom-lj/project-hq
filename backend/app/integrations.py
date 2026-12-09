import os

def notion_status():
    token = os.getenv("NOTION_TOKEN", "").strip()
    project_db = os.getenv("NOTION_PROJECTS_DATABASE_ID", "").strip()
    task_db = os.getenv("NOTION_TASKS_DATABASE_ID", "").strip()
    return {
        "configured": bool(token and project_db),
        "token_present": bool(token),
        "projects_database_present": bool(project_db),
        "tasks_database_present": bool(task_db),
        "mode": "notion-ready" if token and project_db else "local-development",
        "note": "Live Notion CRUD/sync is the next integration milestone; current CRUD persists locally."
    }
