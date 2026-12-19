from collections import defaultdict
from contextlib import asynccontextmanager
import os
from fastapi import APIRouter, FastAPI, Depends, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import delete, desc, func, update

from app.copilot import router as copilot_router
from app.copilot_chat import router as copilot_chat_router
from app.copilot_proposals import router as copilot_proposals_router
from app.database import engine, verify_database_revision
from app.identity import identity_settings, require_legacy_notion, router as identity_router
from app.knowledge import purge_extensions, router as knowledge_router
from app.models import Project, Task, TaskChecklistItem, Idea, ResearchItem, Decision, Milestone, Activity, CopilotProposal, CopilotThread, CopilotTurn, ProjectTextImport
from app.schemas import (
    ProjectCreate, ProjectPatch, TaskCreate, TaskPatch, IdeaCreate, IdeaPatch,
    ResearchCreate, ResearchPatch, DecisionCreate, DecisionPatch,
    MilestoneCreate, MilestonePatch, ChatRequest
)
from app.services import as_dict, record_activity, search_all
from app.project_intelligence import is_complete, parse_day, percent, portfolio_completion, progress_metrics, project_schedule, utc_day
from app.project_plans import router as project_plans_router
from app.text_imports import router as text_imports_router
from app.task_productivity import (
    TaskEntry, child_tasks, lock_task_write, require_task, router as task_productivity_router,
    validate_due_date, validate_parent, workspace_account,
)
from app.record_writes import create_project_record, create_record, project_for_write, update_record
from app.notion_sync import status as notion_sync_status, sync_entity
from app.workspace_data import get_data_db, owned_get, owned_select
from app.workspace_ai import router as workspace_ai_router
from app.workspaces import router as workspace_router

API_VERSION = "0.5.0"


@asynccontextmanager
async def lifespan(app: FastAPI):
    identity_settings()
    verify_database_revision(engine)
    yield

app = FastAPI(title="Project HQ API", version=API_VERSION, lifespan=lifespan)
data_api = APIRouter(dependencies=[Depends(get_data_db)])
legacy_notion_api = APIRouter(dependencies=[Depends(require_legacy_notion), Depends(get_data_db)])
origins = os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])


@app.middleware("http")
async def prevent_api_caching(request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


def entity_router_list(db: Session, model, project_id: str = ""):
    stmt = owned_select(db, model)
    if project_id and hasattr(model, "project_id"):
        stmt = stmt.where(model.project_id == project_id)
    if hasattr(model, "created_at"):
        stmt = stmt.order_by(desc(model.created_at))
    return [as_dict(x) for x in db.scalars(stmt).all()]

def create_entity(db, model, payload, kind, title_field="title", *, server_values=None):
    data = create_record(db, model, payload, kind, title_field, server_values=server_values)
    db.commit()
    return data

def patch_entity(db, model, entity_id, values, kind):
    obj = owned_get(db, model, entity_id)
    if not obj: raise HTTPException(404, f"{kind} not found")
    data = update_record(db, model, obj, values, kind)
    db.commit()
    return data

def delete_entity(db, model, entity_id, kind):
    if model is Project:
        obj = project_for_write(db, entity_id)
    elif model is ResearchItem:
        obj = db.scalar(owned_select(db, model).where(model.id == entity_id).with_for_update())
    else:
        obj = owned_get(db, model, entity_id)
    if not obj: raise HTTPException(404, f"{kind} not found")
    title = getattr(obj, "name", getattr(obj, "title", entity_id))
    if model is Project:
        for child in (Task, Idea, ResearchItem, Decision, Milestone):
            if db.scalar(owned_select(db, child, child.id).where(child.project_id == entity_id).limit(1)):
                raise HTTPException(409, "Remove or reassign linked records before deleting this project.")
        threads = owned_select(db, CopilotThread, CopilotThread.id).where(CopilotThread.project_id == entity_id)
        db.execute(delete(CopilotProposal).where(CopilotProposal.thread_id.in_(threads)))
        db.execute(delete(CopilotTurn).where(CopilotTurn.thread_id.in_(threads)))
        db.execute(delete(CopilotThread).where(CopilotThread.id.in_(threads)))
    if model is ResearchItem:
        db.execute(delete(ProjectTextImport).where(ProjectTextImport.research_id == entity_id))
    if model is Task:
        db.execute(update(Task).where(
            Task.workspace_id == obj.workspace_id, Task.parent_task_id == entity_id,
        ).values(parent_task_id=None))
        db.execute(delete(TaskChecklistItem).where(TaskChecklistItem.task_id == entity_id))
    purge_extensions(db, model.__tablename__, entity_id)
    db.delete(obj)
    record_activity(db, "deleted", kind, entity_id, f"Deleted {kind}: {title}", project_id=getattr(obj, "project_id", None))
    db.commit()
    return {"ok": True, "deleted_id": entity_id}

@data_api.get("/api/health")
def health(db: Session = Depends(get_data_db)):
    return {"status":"ok","service":"project-hq-api","version":API_VERSION,"counts":{
        "projects": db.scalar(owned_select(db, Project, func.count())),
        "tasks": db.scalar(owned_select(db, Task, func.count())),
        "ideas": db.scalar(owned_select(db, Idea, func.count()))
    }}

@data_api.get("/api/overview")
def overview(as_of: str | None = Query(None, max_length=10), db: Session = Depends(get_data_db)):
    day = parse_day(as_of) if as_of is not None else utc_day()
    if day is None:
        raise HTTPException(422, "Enter a valid snapshot date in YYYY-MM-DD format.")
    projects = db.scalars(owned_select(db, Project).order_by(desc(Project.created_at), Project.id)).all()
    tasks = db.scalars(owned_select(db, Task)).all()
    milestones = db.scalars(owned_select(db, Milestone).order_by(Milestone.due_date, Milestone.id)).all()
    tasks_by_project, milestones_by_project = defaultdict(list), defaultdict(list)
    for task in tasks:
        tasks_by_project[task.project_id].append(task)
    for milestone in milestones:
        milestones_by_project[milestone.project_id].append(milestone)
    project_items = []
    for project in projects:
        metrics = progress_metrics(project, tasks_by_project[project.id], milestones_by_project[project.id], day)
        project_items.append({
            **as_dict(project), "completion_percent": metrics["completion"]["percent"],
            "completion": metrics["completion"], "health": metrics["health"],
        })
    open_tasks = [task for task in tasks if not is_complete(task.status)]
    upcoming = [
        as_dict(item) for item in milestones
        if item.project_id and not is_complete(item.status)
        and (due := parse_day(item.due_date)) is not None and due >= day
    ]
    return {
        "projects_total": len(projects),
        "projects_active": sum(1 for p in projects if p.status.lower() == "active"),
        "projects_blocked": sum(1 for p in projects if p.status.lower() == "blocked"),
        "tasks_total": len(tasks),
        "tasks_open": len(open_tasks),
        "tasks_done": len(tasks) - len(open_tasks),
        "tasks_due_today": sum(parse_day(task.due_date) == day for task in open_tasks),
        "tasks_overdue": sum((due := parse_day(task.due_date)) is not None and due < day for task in open_tasks),
        "as_of": day.isoformat(),
        "ideas_inbox": db.scalar(owned_select(db, Idea, func.count()).where(Idea.status == "Inbox")) or 0,
        "research_total": db.scalar(owned_select(db, ResearchItem, func.count())) or 0,
        "projects": project_items,
        "upcoming_milestones": upcoming[:8],
        "recent_activity": [as_dict(a) for a in db.scalars(owned_select(db, Activity).order_by(desc(Activity.created_at)).limit(8)).all()]
    }

@data_api.get("/api/projects")
def list_projects(db: Session = Depends(get_data_db)):
    completion = portfolio_completion(db)
    return {"items": [{**row, "completion_percent": completion.get(row["id"])} for row in entity_router_list(db, Project)]}

@data_api.post("/api/projects")
def create_project(payload: ProjectCreate, db: Session = Depends(get_data_db)):
    data = create_project_record(db, payload)
    db.commit()
    return data

@data_api.get("/api/projects/{entity_id}")
def get_project(entity_id: str, db: Session = Depends(get_data_db)):
    obj = owned_get(db, Project, entity_id)
    if not obj: raise HTTPException(404, "Project not found")
    data = as_dict(obj)
    data["tasks"] = [as_dict(x) for x in db.scalars(owned_select(db, Task).where(Task.project_id == entity_id)).all()]
    data["research"] = [as_dict(x) for x in db.scalars(owned_select(db, ResearchItem).where(ResearchItem.project_id == entity_id)).all()]
    data["decisions"] = [as_dict(x) for x in db.scalars(owned_select(db, Decision).where(Decision.project_id == entity_id)).all()]
    data["milestones"] = [as_dict(x) for x in db.scalars(owned_select(db, Milestone).where(Milestone.project_id == entity_id)).all()]
    return data

@data_api.patch("/api/projects/{entity_id}")
def patch_project(entity_id: str, payload: ProjectPatch, db: Session = Depends(get_data_db)):
    return patch_entity(db, Project, entity_id, payload, "project")

@data_api.delete("/api/projects/{entity_id}")
def delete_project(entity_id: str, db: Session = Depends(get_data_db)):
    return delete_entity(db, Project, entity_id, "project")

@data_api.get("/api/tasks")
def list_tasks(project_id: str = "", status: str = "", priority: str = "", q: str = "", due_before: str = "",
               mine: bool = False, db: Session = Depends(get_data_db)):
    stmt = owned_select(db, Task)
    if mine:
        stmt = stmt.where(Task.assignee_account_id == workspace_account(db))
    if project_id: stmt = stmt.where(Task.project_id == project_id)
    if status: stmt = stmt.where(Task.status == status)
    if priority: stmt = stmt.where(Task.priority == priority)
    if q: stmt = stmt.where(Task.title.ilike(f"%{q}%"))
    if due_before: stmt = stmt.where(Task.due_date != "", Task.due_date <= due_before)
    stmt = stmt.order_by(Task.due_date.asc(), desc(Task.created_at))
    return {"items": [as_dict(x) for x in db.scalars(stmt).all()]}

@data_api.post("/api/tasks")
def create_task(payload: TaskEntry, request: Request, db: Session = Depends(get_data_db)):
    lock_task_write(request, db)
    if not project_for_write(db, payload.project_id): raise HTTPException(400, "project_id must reference an existing project")
    validate_due_date(payload.due_date)
    if not payload.title.strip() or "\x00" in payload.title:
        raise HTTPException(422, "Enter a task title.")
    account = None
    if payload.assign_to_me or payload.parent_task_id:
        account = workspace_account(db)
        if payload.parent_task_id:
            validate_parent(db, payload.parent_task_id, payload.project_id)
    record = TaskCreate.model_validate(payload.model_dump(exclude={"assign_to_me", "parent_task_id"}))
    return create_entity(db, Task, record, "tasks", server_values={
        "parent_task_id": payload.parent_task_id,
        "assignee_account_id": account if payload.assign_to_me else None,
    })

@data_api.patch("/api/tasks/{entity_id}")
def patch_task(entity_id: str, payload: TaskPatch, request: Request, db: Session = Depends(get_data_db)):
    lock_task_write(request, db)
    task = require_task(db, entity_id)
    if "due_date" in payload and payload["due_date"] != task.due_date:
        validate_due_date(payload["due_date"])
    if "project_id" in payload and payload["project_id"] != task.project_id and (
        task.parent_task_id or db.scalar(child_tasks(db, entity_id).limit(1))
    ):
        raise HTTPException(409, "Tasks linked as subtasks must stay in the same project.")
    data = update_record(db, Task, task, payload, "task")
    db.commit()
    return data

@data_api.delete("/api/tasks/{entity_id}")
def delete_task(entity_id: str, request: Request, db: Session = Depends(get_data_db)):
    lock_task_write(request, db)
    return delete_entity(db, Task, entity_id, "task")

@data_api.get("/api/ideas")
def list_ideas(db: Session = Depends(get_data_db)):
    return {"items": entity_router_list(db, Idea)}

@data_api.post("/api/ideas")
def create_idea(payload: IdeaCreate, db: Session = Depends(get_data_db)):
    return create_entity(db, Idea, payload, "ideas")

@data_api.patch("/api/ideas/{entity_id}")
def patch_idea(entity_id: str, payload: IdeaPatch, db: Session = Depends(get_data_db)):
    return patch_entity(db, Idea, entity_id, payload, "idea")

@data_api.delete("/api/ideas/{entity_id}")
def delete_idea(entity_id: str, request: Request, db: Session = Depends(get_data_db)):
    lock_task_write(request, db)
    return delete_entity(db, Idea, entity_id, "idea")

@data_api.get("/api/research")
def list_research(project_id: str = "", db: Session = Depends(get_data_db)):
    return {"items": entity_router_list(db, ResearchItem, project_id)}

@data_api.post("/api/research")
def create_research(payload: ResearchCreate, db: Session = Depends(get_data_db)):
    return create_entity(db, ResearchItem, payload, "research")

@data_api.patch("/api/research/{entity_id}")
def patch_research(entity_id: str, payload: ResearchPatch, db: Session = Depends(get_data_db)):
    return patch_entity(db, ResearchItem, entity_id, payload, "research item")

@data_api.delete("/api/research/{entity_id}")
def delete_research(entity_id: str, request: Request, db: Session = Depends(get_data_db)):
    lock_task_write(request, db)
    return delete_entity(db, ResearchItem, entity_id, "research item")

@data_api.get("/api/decisions")
def list_decisions(project_id: str = "", db: Session = Depends(get_data_db)):
    return {"items": entity_router_list(db, Decision, project_id)}

@data_api.post("/api/decisions")
def create_decision(payload: DecisionCreate, db: Session = Depends(get_data_db)):
    return create_entity(db, Decision, payload, "decisions")

@data_api.patch("/api/decisions/{entity_id}")
def patch_decision(entity_id: str, payload: DecisionPatch, db: Session = Depends(get_data_db)):
    return patch_entity(db, Decision, entity_id, payload, "decision")

@data_api.delete("/api/decisions/{entity_id}")
def delete_decision(entity_id: str, request: Request, db: Session = Depends(get_data_db)):
    lock_task_write(request, db)
    return delete_entity(db, Decision, entity_id, "decision")

@data_api.get("/api/milestones")
def list_milestones(project_id: str = "", db: Session = Depends(get_data_db)):
    return {"items": entity_router_list(db, Milestone, project_id)}

@data_api.post("/api/milestones")
def create_milestone(payload: MilestoneCreate, db: Session = Depends(get_data_db)):
    return create_entity(db, Milestone, payload, "milestones")

@data_api.patch("/api/milestones/{entity_id}")
def patch_milestone(entity_id: str, payload: MilestonePatch, db: Session = Depends(get_data_db)):
    return patch_entity(db, Milestone, entity_id, payload, "milestone")

@data_api.delete("/api/milestones/{entity_id}")
def delete_milestone(entity_id: str, request: Request, db: Session = Depends(get_data_db)):
    lock_task_write(request, db)
    return delete_entity(db, Milestone, entity_id, "milestone")

@data_api.get("/api/search")
def search(q: str = Query(min_length=1, max_length=160), db: Session = Depends(get_data_db)):
    return {"items": search_all(db, q)}

@data_api.get("/api/activity")
def activity(db: Session = Depends(get_data_db)):
    return {"items": [as_dict(a) for a in db.scalars(owned_select(db, Activity).order_by(desc(Activity.created_at)).limit(100)).all()]}

@data_api.get("/api/projects/{entity_id}/workspace")
def project_workspace(entity_id: str, as_of: str | None = Query(None, max_length=10), db: Session = Depends(get_data_db)):
    project = owned_get(db, Project, entity_id)
    if not project: raise HTTPException(404, "Project not found")
    day = parse_day(as_of) if as_of is not None else utc_day()
    if day is None:
        raise HTTPException(422, "Enter a valid snapshot date in YYYY-MM-DD format.")
    task_rows = db.scalars(owned_select(db, Task).where(Task.project_id == entity_id).order_by(Task.due_date.asc())).all()
    milestones = db.scalars(owned_select(db, Milestone).where(Milestone.project_id == entity_id)
                            .order_by(Milestone.due_date.asc(), Milestone.id)).all()
    events = db.scalars(owned_select(db, Activity).where(Activity.project_id == entity_id)
                        .order_by(Activity.created_at.desc(), Activity.id).limit(10)).all()
    metrics = progress_metrics(project, task_rows, milestones, day)
    tasks = [as_dict(task) for task in task_rows]
    task_titles = {task["id"]: task["title"] for task in tasks}
    for task in tasks:
        deps = [x.strip() for x in (task.get("depends_on") or "").split(",") if x.strip()]
        task["dependency_titles"] = [task_titles.get(dep, dep) for dep in deps]
        task["dependencies_valid"] = all(dep in task_titles for dep in deps)
    return {"project": {**as_dict(project), "completion_percent": metrics["completion"]["percent"]}, "tasks": tasks,
      "research": [as_dict(x) for x in db.scalars(owned_select(db, ResearchItem).where(ResearchItem.project_id == entity_id).order_by(desc(ResearchItem.created_at))).all()],
      "decisions": [as_dict(x) for x in db.scalars(owned_select(db, Decision).where(Decision.project_id == entity_id).order_by(desc(Decision.created_at))).all()],
      "milestones": [as_dict(row) for row in milestones], "metrics": metrics,
      "schedule": project_schedule(project, task_rows, milestones), "recent_activity": [as_dict(row) for row in events]}

@legacy_notion_api.get("/api/integrations/notion/status")
def notion_status_endpoint():
    return notion_sync_status()

@legacy_notion_api.post("/api/integrations/notion/sync/{entity_type}")
def notion_sync_one(entity_type: str, db: Session = Depends(get_data_db)):
    try: return sync_entity(db, entity_type)
    except ValueError as e: raise HTTPException(400, str(e))
    except Exception as e: raise HTTPException(502, f"Notion sync failed: {str(e)[:500]}")

@legacy_notion_api.post("/api/integrations/notion/sync-all")
def notion_sync_all(db: Session = Depends(get_data_db)):
    results=[]
    configured=notion_sync_status().get("databases", {})
    for entity_type in ["projects", "tasks", "ideas", "research", "decisions", "milestones"]:
        if not configured.get(entity_type):
            results.append({"entity_type":entity_type,"skipped":True,"note":"Database not configured"})
            continue
        try: results.append(sync_entity(db, entity_type))
        except Exception as e: results.append({"entity_type":entity_type,"error":str(e)[:300]})
    return {"results":results,"ok":all("error" not in r and not r.get("errors") for r in results)}


@data_api.post("/api/ai/chat")
def ai_chat(payload: ChatRequest, db: Session = Depends(get_data_db)):
    message = payload.message.lower()
    projects = db.scalars(owned_select(db, Project)).all()
    tasks = db.scalars(owned_select(db, Task)).all()
    ideas = db.scalars(owned_select(db, Idea)).all()
    project = owned_get(db, Project, payload.project_id) if payload.project_id else None
    if db.info["workspace_id"] is not None and payload.project_id and project is None:
        raise HTTPException(404, "Project not found")
    if "block" in message or "risk" in message:
        blocked = [p for p in projects if p.status.lower() == "blocked"]
        overdue_like = [t for t in tasks if t.status.lower() not in ("done", "completed") and t.due_date]
        answer = f"There are {len(blocked)} projects marked blocked and {len(overdue_like)} open tasks with a due date recorded. Review each task's date and status; due dates are not automatically considered overdue unless compared to today's date."
    elif "today" in message or "work on" in message or "priority" in message:
        open_tasks = [t for t in tasks if t.status.lower() not in ("done", "completed")]
        open_tasks.sort(key=lambda t: (t.priority, t.due_date or "9999"))
        answer = "Suggested focus based on current records:\n" + ("\n".join(f"• {t.title} — {t.priority} — {t.status}" for t in open_tasks[:5]) if open_tasks else "No open tasks found. Add tasks to your projects.")
    elif "idea" in message:
        answer = f"You have {len(ideas)} captured ideas. " + (f"Top impact idea: {max(ideas, key=lambda x: x.impact).title} (impact {max(ideas, key=lambda x: x.impact).impact}/10)." if ideas else "Capture an idea to start triage.")
    elif project:
        related_tasks = [t for t in tasks if t.project_id == project.id]
        top_level = [task for task in related_tasks if not task.parent_task_id]
        progress = percent(sum(is_complete(task.status) for task in top_level), len(top_level))
        completion = f"{progress}% of top-level tasks complete" if progress is not None else "no top-level tasks yet"
        answer = (f"{project.name}: status {project.status}, priority {project.priority}, {completion}. "
                  f"Next action: {project.next_action or 'Not set'}. It has {len(related_tasks)} task(s), "
                  f"{sum(not is_complete(task.status) for task in related_tasks)} still open.")
    else:
        answer = f"Portfolio snapshot: {len(projects)} projects, {sum(1 for p in projects if p.status.lower() == 'active')} active, {len(tasks)} tasks, {len(ideas)} ideas. Ask about priorities, blockers, ideas, or select a project for a more specific summary."
    return {"answer": answer, "mode": "local-starter", "sources": ["current Project HQ records"], "actions": [], "disclaimer": "This starter assistant uses deterministic local logic, not an LLM. Connect an LLM and retrieval pipeline in the AI milestone."}


app.include_router(identity_router)
app.include_router(workspace_router)
app.include_router(workspace_ai_router)
app.include_router(copilot_router)
app.include_router(copilot_chat_router)
app.include_router(copilot_proposals_router)
app.include_router(text_imports_router)
app.include_router(task_productivity_router)
app.include_router(knowledge_router)
app.include_router(project_plans_router)
app.include_router(data_api)
app.include_router(legacy_notion_api)
