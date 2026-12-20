from fastapi import Depends, Header, HTTPException, Request
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.database import get_db
from app.identity import identity_settings, require_session, require_write_origin
from app.models import Workspace, WorkspaceMembership


def get_data_db(
    request: Request,
    db: Session = Depends(get_db),
    workspace_id: str | None = Header(default=None, alias="X-Workspace-ID", max_length=36),
) -> Session:
    return scope_workspace(request, db, workspace_id)


def get_copilot_db(
    request: Request,
    db: Session = Depends(get_db),
    workspace_id: str | None = Header(default=None, alias="X-Workspace-ID", max_length=36),
) -> Session:
    return scope_workspace(request, db, workspace_id, read_only=True)


def scope_workspace(
    request: Request, db: Session, workspace_id: str | None, *, read_only: bool = False
) -> Session:
    settings = identity_settings()
    if settings is None:
        db.info["workspace_id"] = None
        return db

    session = require_session(request, db)
    if not workspace_id:
        raise HTTPException(403, "Select a workspace.")
    unsafe_method = request.method not in {"GET", "HEAD", "OPTIONS"}
    if unsafe_method:
        require_write_origin(request, settings)
    write = unsafe_method and not read_only
    membership = select(WorkspaceMembership).where(
        WorkspaceMembership.workspace_id == workspace_id,
        WorkspaceMembership.account_id == session.account_id,
    )
    if write:
        membership = membership.with_for_update(read=True)
    member = db.scalar(membership)
    if member is None:
        raise HTTPException(404, "Workspace not found.")
    if member.role not in ({"owner", "editor"} if write else {"owner", "editor", "viewer"}):
        raise HTTPException(403, "Your workspace role does not allow this action.")
    db.info["workspace_id"] = member.workspace_id
    db.info["workspace_role"] = member.role
    db.info["account_id"] = session.account_id
    return db


def owned_select(db: Session, model, *columns):
    return select(*(columns or (model,))).select_from(model).where(
        model.workspace_id == db.info["workspace_id"]
    )


def lock_workspace(request: Request, db: Session, *, read_only: bool = False) -> None:
    workspace_id = db.info["workspace_id"]
    if workspace_id is None:
        raise HTTPException(403, "Select a workspace.")
    # Make this the first statement of the transaction, including on SQLite.
    db.rollback()
    db.execute(update(Workspace).where(Workspace.id == workspace_id).values(name=Workspace.name))
    scope_workspace(request, db, workspace_id, read_only=read_only)


def owned_get(db: Session, model, entity_id: str):
    return db.scalar(owned_select(db, model).where(model.id == entity_id))


def owned_add(db: Session, entity) -> None:
    entity.workspace_id = db.info["workspace_id"]
    db.add(entity)
