from contextlib import asynccontextmanager
from uuid import uuid4
import os
from dotenv import load_dotenv
load_dotenv(os.path.join(os.path.dirname(__file__), "..", "..", ".env"))
from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import select, func, desc

from app.database import Base, engine, get_db, migrate_schema
from app.models import Project, Task, Idea, ResearchItem, Decision, Milestone, Activity
from app.schemas import (
    ProjectCreate, ProjectPatch, TaskCreate, TaskPatch, IdeaCreate, IdeaPatch,
    ResearchCreate, ResearchPatch, DecisionCreate, DecisionPatch,
    MilestoneCreate, MilestonePatch, ChatRequest
)
from app.services import uid, as_dict, record_activity, search_all
from app.notion_sync import status as notion_sync_status, sync_entity

@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    migrate_schema()
    yield

app = FastAPI(title="Project HQ API", version="0.4.1", lifespan=lifespan)
origins = os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

def entity_router_list(db: Session, model, project_id: str = ""):
    stmt = select(model)
    if project_id and hasattr(model, "project_id"):
        stmt = stmt.where(model.project_id == project_id)
    if hasattr(model, "created_at"):
        stmt = stmt.order_by(desc(model.created_at))
    return [as_dict(x) for x in db.scalars(stmt).all()]

def create_entity(db, model, payload, kind, title_field="title"):
    values = payload.model_dump()
    if model is Task and not values.get("project_id"):
        raise HTTPException(422, "A task requires a project.")
    if values.get("project_id") and not db.get(Project, values["project_id"]):
        raise HTTPException(422, "Project does not exist.")
    obj = model(id=uid(), **values)
    db.add(obj); db.commit(); db.refresh(obj)
    record_activity(db, "created", kind, obj.id, f"Created {kind[:-1] if kind.endswith('s') else kind}: {getattr(obj, title_field)}")
    return as_dict(obj)

def patch_entity(db, model, entity_id, payload, kind):
    obj = db.get(model, entity_id)
    if not obj: raise HTTPException(404, f"{kind} not found")
    values = payload.model_dump(exclude_unset=True)
    if "project_id" in values and ((model is Task and not values["project_id"]) or (values["project_id"] and not db.get(Project, values["project_id"]))):
        raise HTTPException(422, "Valid project required.")
    for key, value in values.items():
        setattr(obj, key, value)
    db.commit(); db.refresh(obj)
    record_activity(db, "updated", kind, obj.id, f"Updated {kind}: {getattr(obj, 'name', getattr(obj, 'title', entity_id))}")
    return as_dict(obj)

def delete_entity(db, model, entity_id, kind):
    obj = db.get(model, entity_id)
    if not obj: raise HTTPException(404, f"{kind} not found")
    title = getattr(obj, "name", getattr(obj, "title", entity_id))
    if model is Project:
        for child in (Task, Idea, ResearchItem, Decision, Milestone):
            if db.scalar(select(child.id).where(child.project_id == entity_id).limit(1)):
                raise HTTPException(409, "Remove or reassign linked records before deleting this project.")
    db.delete(obj); db.commit()
    record_activity(db, "deleted", kind, entity_id, f"Deleted {kind}: {title}")
    return {"ok": True, "deleted_id": entity_id}

@app.get("/api/health")
def health(db: Session = Depends(get_db)):
    return {"status":"ok","service":"project-hq-api","version":"0.4.1","counts":{
        "projects": db.scalar(select(func.count()).select_from(Project)),
        "tasks": db.scalar(select(func.count()).select_from(Task)),
        "ideas": db.scalar(select(func.count()).select_from(Idea))
    }}

@app.get("/api/overview")
def overview(db: Session = Depends(get_db)):
    projects = db.scalars(select(Project)).all()
    tasks = db.scalars(select(Task)).all()
    return {
        "projects_total": len(projects),
        "projects_active": sum(1 for p in projects if p.status.lower() == "active"),
        "projects_blocked": sum(1 for p in projects if p.status.lower() == "blocked"),
        "tasks_total": len(tasks),
        "tasks_open": sum(1 for t in tasks if t.status.lower() not in ("done", "completed")),
        "tasks_done": sum(1 for t in tasks if t.status.lower() in ("done", "completed")),
        "ideas_inbox": db.scalar(select(func.count()).select_from(Idea).where(Idea.status == "Inbox")) or 0,
        "research_total": db.scalar(select(func.count()).select_from(ResearchItem)) or 0,
        "projects": [as_dict(p) for p in projects],
        "recent_activity": [as_dict(a) for a in db.scalars(select(Activity).order_by(desc(Activity.created_at)).limit(8)).all()]
    }

@app.get("/api/projects")
def list_projects(db: Session = Depends(get_db)):
    return {"items": entity_router_list(db, Project)}

@app.post("/api/projects")
def create_project(payload: ProjectCreate, db: Session = Depends(get_db)):
    obj = Project(id=uid(), **payload.model_dump())
    db.add(obj); db.commit(); db.refresh(obj)
    record_activity(db, "created", "project", obj.id, f"Created project: {obj.name}")
    return as_dict(obj)

@app.get("/api/projects/{entity_id}")
def get_project(entity_id: str, db: Session = Depends(get_db)):
    obj = db.get(Project, entity_id)
    if not obj: raise HTTPException(404, "Project not found")
    data = as_dict(obj)
    data["tasks"] = [as_dict(x) for x in db.scalars(select(Task).where(Task.project_id == entity_id)).all()]
    data["research"] = [as_dict(x) for x in db.scalars(select(ResearchItem).where(ResearchItem.project_id == entity_id)).all()]
    data["decisions"] = [as_dict(x) for x in db.scalars(select(Decision).where(Decision.project_id == entity_id)).all()]
    data["milestones"] = [as_dict(x) for x in db.scalars(select(Milestone).where(Milestone.project_id == entity_id)).all()]
    return data

@app.patch("/api/projects/{entity_id}")
def patch_project(entity_id: str, payload: ProjectPatch, db: Session = Depends(get_db)):
    return patch_entity(db, Project, entity_id, payload, "project")

@app.delete("/api/projects/{entity_id}")
def delete_project(entity_id: str, db: Session = Depends(get_db)):
    return delete_entity(db, Project, entity_id, "project")

@app.get("/api/tasks")
def list_tasks(project_id: str = "", status: str = "", priority: str = "", q: str = "", due_before: str = "", db: Session = Depends(get_db)):
    stmt = select(Task)
    if project_id: stmt = stmt.where(Task.project_id == project_id)
    if status: stmt = stmt.where(Task.status == status)
    if priority: stmt = stmt.where(Task.priority == priority)
    if q: stmt = stmt.where(Task.title.ilike(f"%{q}%"))
    if due_before: stmt = stmt.where(Task.due_date != "", Task.due_date <= due_before)
    stmt = stmt.order_by(Task.due_date.asc(), desc(Task.created_at))
    return {"items": [as_dict(x) for x in db.scalars(stmt).all()]}

@app.post("/api/tasks")
def create_task(payload: TaskCreate, db: Session = Depends(get_db)):
    if not db.get(Project, payload.project_id): raise HTTPException(400, "project_id must reference an existing project")
    return create_entity(db, Task, payload, "tasks")

@app.patch("/api/tasks/{entity_id}")
def patch_task(entity_id: str, payload: TaskPatch, db: Session = Depends(get_db)):
    return patch_entity(db, Task, entity_id, payload, "task")

@app.delete("/api/tasks/{entity_id}")
def delete_task(entity_id: str, db: Session = Depends(get_db)):
    return delete_entity(db, Task, entity_id, "task")

@app.get("/api/ideas")
def list_ideas(db: Session = Depends(get_db)):
    return {"items": entity_router_list(db, Idea)}

@app.post("/api/ideas")
def create_idea(payload: IdeaCreate, db: Session = Depends(get_db)):
    return create_entity(db, Idea, payload, "ideas")

@app.patch("/api/ideas/{entity_id}")
def patch_idea(entity_id: str, payload: IdeaPatch, db: Session = Depends(get_db)):
    return patch_entity(db, Idea, entity_id, payload, "idea")

@app.delete("/api/ideas/{entity_id}")
def delete_idea(entity_id: str, db: Session = Depends(get_db)):
    return delete_entity(db, Idea, entity_id, "idea")

@app.get("/api/research")
def list_research(project_id: str = "", db: Session = Depends(get_db)):
    return {"items": entity_router_list(db, ResearchItem, project_id)}

@app.post("/api/research")
def create_research(payload: ResearchCreate, db: Session = Depends(get_db)):
    return create_entity(db, ResearchItem, payload, "research")

@app.patch("/api/research/{entity_id}")
def patch_research(entity_id: str, payload: ResearchPatch, db: Session = Depends(get_db)):
    return patch_entity(db, ResearchItem, entity_id, payload, "research item")

@app.delete("/api/research/{entity_id}")
def delete_research(entity_id: str, db: Session = Depends(get_db)):
    return delete_entity(db, ResearchItem, entity_id, "research item")

@app.get("/api/decisions")
def list_decisions(project_id: str = "", db: Session = Depends(get_db)):
    return {"items": entity_router_list(db, Decision, project_id)}

@app.post("/api/decisions")
def create_decision(payload: DecisionCreate, db: Session = Depends(get_db)):
    return create_entity(db, Decision, payload, "decisions")

@app.patch("/api/decisions/{entity_id}")
def patch_decision(entity_id: str, payload: DecisionPatch, db: Session = Depends(get_db)):
    return patch_entity(db, Decision, entity_id, payload, "decision")

@app.delete("/api/decisions/{entity_id}")
def delete_decision(entity_id: str, db: Session = Depends(get_db)):
    return delete_entity(db, Decision, entity_id, "decision")

@app.get("/api/milestones")
def list_milestones(project_id: str = "", db: Session = Depends(get_db)):
    return {"items": entity_router_list(db, Milestone, project_id)}

@app.post("/api/milestones")
def create_milestone(payload: MilestoneCreate, db: Session = Depends(get_db)):
    return create_entity(db, Milestone, payload, "milestones")

@app.patch("/api/milestones/{entity_id}")
def patch_milestone(entity_id: str, payload: MilestonePatch, db: Session = Depends(get_db)):
    return patch_entity(db, Milestone, entity_id, payload, "milestone")

@app.delete("/api/milestones/{entity_id}")
def delete_milestone(entity_id: str, db: Session = Depends(get_db)):
    return delete_entity(db, Milestone, entity_id, "milestone")

@app.get("/api/search")
def search(q: str = Query(min_length=1, max_length=160), db: Session = Depends(get_db)):
    return {"items": search_all(db, q)}

@app.get("/api/activity")
def activity(db: Session = Depends(get_db)):
    return {"items": [as_dict(a) for a in db.scalars(select(Activity).order_by(desc(Activity.created_at)).limit(100)).all()]}

@app.get("/api/projects/{entity_id}/workspace")
def project_workspace(entity_id: str, db: Session = Depends(get_db)):
    project = db.get(Project, entity_id)
    if not project: raise HTTPException(404, "Project not found")
    tasks = [as_dict(x) for x in db.scalars(select(Task).where(Task.project_id == entity_id).order_by(Task.due_date.asc())).all()]
    task_ids = {t["id"] for t in tasks}
    for task in tasks:
        deps = [x.strip() for x in (task.get("depends_on") or "").split(",") if x.strip()]
        task["dependency_titles"] = [next((t["title"] for t in tasks if t["id"] == dep), dep) for dep in deps]
        task["dependencies_valid"] = all(dep in task_ids for dep in deps)
    return {"project": as_dict(project), "tasks": tasks,
      "research": [as_dict(x) for x in db.scalars(select(ResearchItem).where(ResearchItem.project_id == entity_id).order_by(desc(ResearchItem.created_at))).all()],
      "decisions": [as_dict(x) for x in db.scalars(select(Decision).where(Decision.project_id == entity_id).order_by(desc(Decision.created_at))).all()],
      "milestones": [as_dict(x) for x in db.scalars(select(Milestone).where(Milestone.project_id == entity_id).order_by(Milestone.due_date.asc())).all()]}

@app.get("/api/integrations/notion/status")
def notion_status_endpoint():
    return notion_sync_status()

@app.post("/api/integrations/notion/sync/{entity_type}")
def notion_sync_one(entity_type: str, db: Session = Depends(get_db)):
    try: return sync_entity(db, entity_type)
    except ValueError as e: raise HTTPException(400, str(e))
    except Exception as e: raise HTTPException(502, f"Notion sync failed: {str(e)[:500]}")

@app.post("/api/integrations/notion/sync-all")
def notion_sync_all(db: Session = Depends(get_db)):
    results=[]
    configured=notion_sync_status().get("databases", {})
    for entity_type in ["projects", "tasks", "ideas", "research", "decisions", "milestones"]:
        if not configured.get(entity_type):
            results.append({"entity_type":entity_type,"skipped":True,"note":"Database not configured"})
            continue
        try: results.append(sync_entity(db, entity_type))
        except Exception as e: results.append({"entity_type":entity_type,"error":str(e)[:300]})
    return {"results":results,"ok":all("error" not in r and not r.get("errors") for r in results)}


@app.post("/api/ai/chat")
def ai_chat(payload: ChatRequest, db: Session = Depends(get_db)):
    message = payload.message.lower()
    projects = db.scalars(select(Project)).all()
    tasks = db.scalars(select(Task)).all()
    ideas = db.scalars(select(Idea)).all()
    project = db.get(Project, payload.project_id) if payload.project_id else None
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
