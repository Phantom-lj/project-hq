from fastapi import HTTPException

from app.models import Project, Task
from app.services import as_dict, record_activity, uid
from app.workspace_data import owned_add, owned_select


def create_project_record(db, payload):
    project = Project(id=uid(), **payload.model_dump())
    owned_add(db, project)
    db.flush()
    db.refresh(project)
    record_activity(db, "created", "project", project.id, f"Created project: {project.name}")
    return as_dict(project)


def project_for_write(db, project_id: str):
    return db.scalar(owned_select(db, Project).where(Project.id == project_id).with_for_update())


def validate_task_dependencies(db, project_id: str, dependencies: str, task_id: str):
    if db.info["workspace_id"] is None:
        return
    requested = {part.strip() for part in dependencies.split(",") if part.strip()}
    if requested:
        available = set(db.scalars(owned_select(db, Task, Task.id).where(
            Task.project_id == project_id, Task.id != task_id, Task.id.in_(requested),
        )))
        if available != requested:
            raise HTTPException(422, "Task dependencies must belong to this project.")


def create_record(db, model, payload, kind, title_field="title", *, server_values=None):
    values = payload.model_dump()
    if server_values:
        values.update(server_values)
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
    record_activity(db, "created", kind, obj.id,
                    f"Created {kind[:-1] if kind.endswith('s') else kind}: {getattr(obj, title_field)}",
                    project_id=getattr(obj, "project_id", None))
    return as_dict(obj)


def update_record(db, model, obj, values, kind):
    if "project_id" in values and ((model is Task and not values["project_id"]) or (values["project_id"] and not project_for_write(db, values["project_id"]))):
        raise HTTPException(422, "Valid project required.")
    if model is Task and {"project_id", "depends_on"} & values.keys():
        project_id = values.get("project_id", obj.project_id)
        validate_task_dependencies(db, project_id, values.get("depends_on", obj.depends_on), obj.id)
    for key, value in values.items():
        setattr(obj, key, value)
    db.flush()
    db.refresh(obj)
    record_activity(db, "updated", kind, obj.id,
                    f"Updated {kind}: {getattr(obj, 'name', getattr(obj, 'title', obj.id))}",
                    project_id=getattr(obj, "project_id", None))
    return as_dict(obj)
