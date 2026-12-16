from datetime import date
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, StrictBool
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Task, TaskChecklistItem
from app.schemas import TaskCreate
from app.services import as_dict, record_activity
from app.workspace_data import get_data_db, lock_workspace, owned_get, owned_select

router = APIRouter(prefix="/api/tasks", tags=["task productivity"])


class TaskEntry(TaskCreate):
    model_config = ConfigDict(extra="forbid")
    assign_to_me: StrictBool = False
    parent_task_id: str | None = Field(default=None, min_length=1, max_length=36)


class Assignment(BaseModel):
    model_config = ConfigDict(extra="forbid")
    assigned: StrictBool


class ChecklistTitle(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    title: str = Field(min_length=1, max_length=220, pattern=r"^[^\x00]+$")


class ChecklistState(BaseModel):
    model_config = ConfigDict(extra="forbid")
    completed: StrictBool


def workspace_account(db: Session) -> str:
    account = db.info.get("account_id")
    if not account or not db.info.get("workspace_id"):
        raise HTTPException(403, "Sign in and select a workspace to use personal task tools.")
    return account


def lock_task_write(request: Request, db: Session) -> None:
    if db.info["workspace_id"] is not None:
        lock_workspace(request, db)


def require_task(db: Session, task_id: str) -> Task:
    task = owned_get(db, Task, task_id)
    if task is None:
        raise HTTPException(404, "Task not found.")
    return task


def validate_due_date(value: str) -> None:
    if value == "":
        return
    try:
        if date.fromisoformat(value).isoformat() == value:
            return
    except ValueError:
        pass
    raise HTTPException(422, "Enter a valid due date in YYYY-MM-DD format.")


def child_tasks(db: Session, task_id: str):
    return owned_select(db, Task).where(Task.parent_task_id == task_id)


def validate_parent(db: Session, parent_id: str, project_id: str) -> None:
    parent = require_task(db, parent_id)
    if parent.project_id != project_id or parent.parent_task_id:
        raise HTTPException(422, "Choose a top-level task in the same project.")


def checklist(task_id: str):
    return select(TaskChecklistItem).where(TaskChecklistItem.task_id == task_id)


@router.get("/{task_id}/details")
def task_details(task_id: str, db: Session = Depends(get_data_db)):
    account = workspace_account(db)
    task = require_task(db, task_id)
    parent = owned_get(db, Task, task.parent_task_id) if task.parent_task_id else None
    return {
        "assignment": "mine" if task.assignee_account_id == account
        else "other" if task.assignee_account_id else "unassigned",
        "parent": {"id": parent.id, "title": parent.title} if parent else None,
        "subtasks": [as_dict(child) for child in db.scalars(child_tasks(db, task_id)
                     .order_by(Task.created_at, Task.id))],
        "checklist": [as_dict(item) for item in db.scalars(checklist(task_id)
                      .order_by(TaskChecklistItem.created_at, TaskChecklistItem.id))],
    }


@router.put("/{task_id}/my-assignment")
def change_assignment(task_id: str, payload: Assignment, request: Request, db: Session = Depends(get_data_db)):
    lock_task_write(request, db)
    account = workspace_account(db)
    task = require_task(db, task_id)
    if task.assignee_account_id not in (None, account):
        raise HTTPException(409, "This task is assigned to another workspace member.")
    assignee = account if payload.assigned else None
    if task.assignee_account_id != assignee:
        task.assignee_account_id = assignee
        action = "assigned" if payload.assigned else "unassigned"
        record_activity(db, action, "task", task.id, f"{action.title()} task: {task.title}", project_id=task.project_id)
    db.commit()
    return {"assignment": "mine" if payload.assigned else "unassigned"}


@router.post("/{task_id}/checklist", status_code=201)
def add_item(task_id: str, payload: ChecklistTitle, request: Request, db: Session = Depends(get_data_db)):
    lock_task_write(request, db)
    workspace_account(db)
    require_task(db, task_id)
    if db.scalar(select(func.count()).select_from(TaskChecklistItem).where(TaskChecklistItem.task_id == task_id)) >= 100:
        raise HTTPException(409, "A task can have up to 100 checklist items.")
    item = TaskChecklistItem(id=str(uuid4()), task_id=task_id, title=payload.title)
    db.add(item)
    db.flush()
    result = as_dict(item)
    db.commit()
    return result


def require_item(db: Session, task_id: str, item_id: str) -> TaskChecklistItem:
    workspace_account(db)
    require_task(db, task_id)
    item = db.scalar(checklist(task_id).where(TaskChecklistItem.id == item_id))
    if item is None:
        raise HTTPException(404, "Checklist item not found.")
    return item


@router.patch("/{task_id}/checklist/{item_id}")
def toggle_item(task_id: str, item_id: str, payload: ChecklistState, request: Request,
                db: Session = Depends(get_data_db)):
    lock_task_write(request, db)
    item = require_item(db, task_id, item_id)
    item.completed = payload.completed
    db.flush()
    result = as_dict(item)
    db.commit()
    return result


@router.delete("/{task_id}/checklist/{item_id}", status_code=204)
def remove_item(task_id: str, item_id: str, request: Request, db: Session = Depends(get_data_db)):
    lock_task_write(request, db)
    db.delete(require_item(db, task_id, item_id))
    db.commit()
    return Response(status_code=204)
