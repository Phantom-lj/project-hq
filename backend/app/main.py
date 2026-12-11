from contextlib import asynccontextmanager
import os
from fastapi import APIRouter, FastAPI, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import desc, func

from app.copilot import router as copilot_router
from app.database import engine, verify_database_revision
from app.identity import identity_settings, require_legacy_notion, router as identity_router
from app.models import Project, Task, Idea, ResearchItem, Decision, Milestone, Activity
from app.schemas import (
    ProjectCreate, ProjectPatch, TaskCreate, TaskPatch, IdeaCreate, IdeaPatch,
    ResearchCreate, ResearchPatch, DecisionCreate, DecisionPatch,
    MilestoneCreate, MilestonePatch, ChatRequest
)
from app.services import uid, as_dict, record_activity, search_all
from app.notion_sync import status as notion_sync_status, sync_entity
from app.workspace_data import get_data_db, owned_add, owned_get, owned_select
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


def project_for_write(db: Session, project_id: str):
    return db.scalar(
        owned_select(db, Project).where(Project.id == project_id).with_for_update()
    )


def validate_task_dependencies(db: Session, project_id: str, dependencies: str, task_id: str):
    if db.info["workspace_id"] is None:
        return
    requested = {part.strip() for part in dependencies.split(",") if part.strip()}
    if requested:
        available = set(db.scalars(owned_select(db, Task, Task.id).where(
            Task.project_id == project_id, Task.id != task_id, Task.id.in_(requested),
        )))
        if available != requested:
            raise HTTPException(422, "Task dependencies must belong to this project.")


def entity_router_list(db: Session, model, project_id: str = ""):
    stmt = owned_select(db, model)
    if project_id and hasattr(model, "project_id"):
        stmt = stmt.where(model.project_id == project_id)
    if hasattr(model, "created_at"):
        stmt = stmt.order_by(desc(model.created_at))
    return [as_dict(x) for x in db.scalars(stmt).all()]

def create_entity(db, model, payload, kind, title_field="title"):
    values = payload.model_dump()
    if model is Task and not values.get("project_id"):
        raise HTTPException(422, "A task requires a project.")
    if values.get("project_id") and not project_for_write(db, values["project_id"]):
        raise HTTPException(422, "Project does not exist.")
    if model is Task:
        validate_task_dependencies(db, values["project_id"], values["depends_on"], "")
    obj = model(id=uid(), **values)
    owned_add(db, obj)
    db.flush()
    db.refresh(obj)
    record_activity(db, "created", kind, obj.id, f"Created {kind[:-1] if kind.endswith('s') else kind}: {getattr(obj, title_field)}")
    data = as_dict(obj)
    db.commit()
    return data

def patch_entity(db, model, entity_id, values, kind):
    obj = owned_get(db, model, entity_id)
    if not obj: raise HTTPException(404, f"{kind} not found")
    if "project_id" in values and ((model is Task and not values["project_id"]) or (values["project_id"] and not project_for_write(db, values["project_id"]))):
        raise HTTPException(422, "Valid project required.")
    if model is Task and {"project_id", "depends_on"} & values.keys():
        project_id = values.get("project_id", obj.project_id)
        validate_task_dependencies(db, project_id, values.get("depends_on", obj.depends_on), obj.id)
    for key, value in values.items():
        setattr(obj, key, value)
    db.flush()
    db.refresh(obj)
    record_activity(db, "updated", kind, obj.id, f"Updated {kind}: {getattr(obj, 'name', getattr(obj, 'title', entity_id))}")
    data = as_dict(obj)
    db.commit()
    return data

def delete_entity(db, model, entity_id, kind):
    obj = project_for_write(db, entity_id) if model is Project else owned_get(db, model, entity_id)
    if not obj: raise HTTPException(404, f"{kind} not found")
    title = getattr(obj, "name", getattr(obj, "title", entity_id))
    if model is Project:
        for child in (Task, Idea, ResearchItem, Decision, Milestone):
            if db.scalar(owned_select(db, child, child.id).where(child.project_id == entity_id).limit(1)):
                raise HTTPException(409, "Remove or reassign linked records before deleting this project.")
    db.delete(obj)
    record_activity(db, "deleted", kind, entity_id, f"Deleted {kind}: {title}")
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
def overview(db: Session = Depends(get_data_db)):
    projects = db.scalars(owned_select(db, Project)).all()
    tasks = db.scalars(owned_select(db, Task)).all()
    return {
        "projects_total": len(projects),
        "projects_active": sum(1 for p in projects if p.status.lower() == "active"),
        "projects_blocked": sum(1 for p in projects if p.status.lower() == "blocked"),
        "tasks_total": len(tasks),
        "tasks_open": sum(1 for t in tasks if t.status.lower() not in ("done", "completed")),
        "tasks_done": sum(1 for t in tasks if t.status.lower() in ("done", "completed")),
        "ideas_inbox": db.scalar(owned_select(db, Idea, func.count()).where(Idea.status == "Inbox")) or 0,
        "research_total": db.scalar(owned_select(db, ResearchItem, func.count())) or 0,
        "projects": [as_dict(p) for p in projects],
        "recent_activity": [as_dict(a) for a in db.scalars(owned_select(db, Activity).order_by(desc(Activity.created_at)).limit(8)).all()]
    }

@data_api.get("/api/projects")
def list_projects(db: Session = Depends(get_data_db)):
    return {"items": entity_router_list(db, Project)}

@data_api.post("/api/projects")
def create_project(payload: ProjectCreate, db: Session = Depends(get_data_db)):
    obj = Project(id=uid(), **payload.model_dump())
    owned_add(db, obj)
    db.flush()
    db.refresh(obj)
    record_activity(db, "created", "project", obj.id, f"Created project: {obj.name}")
    data = as_dict(obj)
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
def list_tasks(project_id: str = "", status: str = "", priority: str = "", q: str = "", due_before: str = "", db: Session = Depends(get_data_db)):
    stmt = owned_select(db, Task)
    if project_id: stmt = stmt.where(Task.project_id == project_id)
    if status: stmt = stmt.where(Task.status == status)
    if priority: stmt = stmt.where(Task.priority == priority)
    if q: stmt = stmt.where(Task.title.ilike(f"%{q}%"))
    if due_before: stmt = stmt.where(Task.due_date != "", Task.due_date <= due_before)
    stmt = stmt.order_by(Task.due_date.asc(), desc(Task.created_at))
    return {"items": [as_dict(x) for x in db.scalars(stmt).all()]}

@data_api.post("/api/tasks")
def create_task(payload: TaskCreate, db: Session = Depends(get_data_db)):
    if not project_for_write(db, payload.project_id): raise HTTPException(400, "project_id must reference an existing project")
    return create_entity(db, Task, payload, "tasks")

@data_api.patch("/api/tasks/{entity_id}")
def patch_task(entity_id: str, payload: TaskPatch, db: Session = Depends(get_data_db)):
    return patch_entity(db, Task, entity_id, payload, "task")

@data_api.delete("/api/tasks/{entity_id}")
def delete_task(entity_id: str, db: Session = Depends(get_data_db)):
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
def delete_idea(entity_id: str, db: Session = Depends(get_data_db)):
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
def delete_research(entity_id: str, db: Session = Depends(get_data_db)):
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
def delete_decision(entity_id: str, db: Session = Depends(get_data_db)):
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
def delete_milestone(entity_id: str, db: Session = Depends(get_data_db)):
    return delete_entity(db, Milestone, entity_id, "milestone")

@data_api.get("/api/search")
def search(q: str = Query(min_length=1, max_length=160), db: Session = Depends(get_data_db)):
    return {"items": search_all(db, q)}

@data_api.get("/api/activity")
def activity(db: Session = Depends(get_data_db)):
    return {"items": [as_dict(a) for a in db.scalars(owned_select(db, Activity).order_by(desc(Activity.created_at)).limit(100)).all()]}

@data_api.get("/api/projects/{entity_id}/workspace")
def project_workspace(entity_id: str, db: Session = Depends(get_data_db)):
    project = owned_get(db, Project, entity_id)
    if not project: raise HTTPException(404, "Project not found")
    tasks = [as_dict(x) for x in db.scalars(owned_select(db, Task).where(Task.project_id == entity_id).order_by(Task.due_date.asc())).all()]
    task_ids = {t["id"] for t in tasks}
    for task in tasks:
        deps = [x.strip() for x in (task.get("depends_on") or "").split(",") if x.strip()]
        task["dependency_titles"] = [next((t["title"] for t in tasks if t["id"] == dep), dep) for dep in deps]
        task["dependencies_valid"] = all(dep in task_ids for dep in deps)
    return {"project": as_dict(project), "tasks": tasks,
      "research": [as_dict(x) for x in db.scalars(owned_select(db, ResearchItem).where(ResearchItem.project_id == entity_id).order_by(desc(ResearchItem.created_at))).all()],
      "decisions": [as_dict(x) for x in db.scalars(owned_select(db, Decision).where(Decision.project_id == entity_id).order_by(desc(Decision.created_at))).all()],
      "milestones": [as_dict(x) for x in db.scalars(owned_select(db, Milestone).where(Milestone.project_id == entity_id).order_by(Milestone.due_date.asc())).all()]}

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
        answer = f"{project.name}: status {project.status}, priority {project.priority}, progress {project.progress}%. Next action: {project.next_action or 'Not set'}. It has {len(related_tasks)} task(s), {sum(1 for t in related_tasks if t.status.lower() not in ('done','completed'))} still open."
    else:
        answer = f"Portfolio snapshot: {len(projects)} projects, {sum(1 for p in projects if p.status.lower() == 'active')} active, {len(tasks)} tasks, {len(ideas)} ideas. Ask about priorities, blockers, ideas, or select a project for a more specific summary."
    return {"answer": answer, "mode": "local-starter", "sources": ["current Project HQ records"], "actions": [], "disclaimer": "This starter assistant uses deterministic local logic, not an LLM. Connect an LLM and retrieval pipeline in the AI milestone."}


app.include_router(identity_router)
app.include_router(workspace_router)
app.include_router(copilot_router)
app.include_router(data_api)
app.include_router(legacy_notion_api)
