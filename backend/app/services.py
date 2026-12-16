from uuid import uuid4
from sqlalchemy.orm import Session
from sqlalchemy import or_
from app.models import Project, Task, Idea, ResearchItem, Decision, Milestone, Activity
from app.workspace_data import owned_add, owned_select

def uid():
    return str(uuid4())

def record_activity(db: Session, action: str, entity_type: str, entity_id: str, summary: str, *, project_id=None):
    owned_add(db, Activity(id=uid(), action=action, entity_type=entity_type, entity_id=entity_id,
                           summary=summary, project_id=(entity_id if entity_type == "project" else project_id) or None))

def as_dict(obj):
    data = {c.name: getattr(obj, c.name) for c in obj.__table__.columns if c.name != "workspace_id"}
    for k, v in data.items():
        if hasattr(v, "isoformat"):
            data[k] = v.isoformat()
    return data

MODEL_MAP = {
    "projects": (Project, "name"),
    "tasks": (Task, "title"),
    "ideas": (Idea, "title"),
    "research": (ResearchItem, "title"),
    "decisions": (Decision, "title"),
    "milestones": (Milestone, "title"),
}

def search_all(db: Session, q: str):
    q = q.strip()
    if not q:
        return []
    results = []
    for kind, (model, title_field) in MODEL_MAP.items():
        fields = [getattr(model, title_field)]
        if hasattr(model, "description"): fields.append(model.description)
        if hasattr(model, "summary"): fields.append(model.summary)
        if hasattr(model, "rationale"): fields.append(model.rationale)
        for name in ("kind", "category", "tags", "context", "chosen_option"):
            if hasattr(model, name):
                fields.append(getattr(model, name))
        stmt = owned_select(db, model).where(or_(*[field.icontains(q, autoescape=True) for field in fields]))
        stmt = stmt.order_by(getattr(model, title_field), model.id).limit(20)
        for obj in db.scalars(stmt).all():
            row = as_dict(obj)
            row["entity_type"] = kind
            row["display_title"] = row.get(title_field, "Untitled")
            results.append(row)
    return results[:100]
