from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, StringConstraints
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from typing_extensions import Annotated

from app.database import get_db
from app.identity import require_identity, require_session, require_write_origin
from app.models import IdentityAccount, Workspace, WorkspaceMembership

router = APIRouter(prefix="/api/workspaces", tags=["workspaces"], dependencies=[Depends(require_identity)])


class WorkspaceCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]


class MemberRole(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: Literal["editor", "viewer"]


class MemberCreate(MemberRole):
    account_id: UUID


def acting_account(request: Request, db: Session = Depends(get_db)) -> str:
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        require_write_origin(request, require_identity())
    return require_session(request, db).account_id


def owner_workspace(db: Session, workspace_id: UUID, account_id: str, *, write=False) -> Workspace:
    statement = select(Workspace).join(WorkspaceMembership).where(
        Workspace.id == str(workspace_id), WorkspaceMembership.account_id == account_id,
        WorkspaceMembership.role == "owner",
    )
    if write:
        # Serialize changes to this workspace's membership list.
        statement = statement.with_for_update(of=Workspace)
    workspace = db.scalar(statement)
    if workspace is None:
        raise HTTPException(404, "Workspace not found.")
    return workspace


def workspace_view(workspace: Workspace, role: str):
    return {"id": workspace.id, "name": workspace.name, "role": role}


def member_view(member: WorkspaceMembership):
    return {"account_id": member.account_id, "role": member.role}


@router.get("")
def list_workspaces(account_id: str = Depends(acting_account), db: Session = Depends(get_db)):
    result = db.execute(
        select(Workspace, WorkspaceMembership.role).join(WorkspaceMembership)
        .where(WorkspaceMembership.account_id == account_id).order_by(Workspace.name, Workspace.id)
    )
    return {"items": [workspace_view(workspace, role) for workspace, role in result]}


@router.post("", status_code=201)
def create_workspace(
    payload: WorkspaceCreate, account_id: str = Depends(acting_account), db: Session = Depends(get_db),
):
    workspace = Workspace(id=str(uuid4()), name=payload.name)
    db.add(workspace)
    db.flush()
    db.add(WorkspaceMembership(workspace_id=workspace.id, account_id=account_id, role="owner"))
    result = workspace_view(workspace, "owner")
    db.commit()
    return result


@router.get("/{workspace_id}/members")
def list_members(workspace_id: UUID, account_id: str = Depends(acting_account), db: Session = Depends(get_db)):
    workspace = owner_workspace(db, workspace_id, account_id)
    members = db.scalars(select(WorkspaceMembership).where(
        WorkspaceMembership.workspace_id == workspace.id
    ).order_by(WorkspaceMembership.role, WorkspaceMembership.account_id))
    return {"items": [member_view(member) for member in members]}


@router.post("/{workspace_id}/members", status_code=201)
def add_member(
    workspace_id: UUID, payload: MemberCreate,
    account_id: str = Depends(acting_account), db: Session = Depends(get_db),
):
    workspace = owner_workspace(db, workspace_id, account_id, write=True)
    target_id = str(payload.account_id)
    target = db.get(IdentityAccount, target_id)
    if target is None or target.issuer != require_identity().issuer:
        raise HTTPException(404, "Account not found.")
    member = WorkspaceMembership(workspace_id=workspace.id, account_id=target_id, role=payload.role)
    result = member_view(member)
    db.add(member)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        if db.get(WorkspaceMembership, (str(workspace_id), target_id)):
            raise HTTPException(409, "Account is already a member.") from None
        raise
    return result


def editable_member(db: Session, workspace_id: UUID, actor: str, target: UUID) -> WorkspaceMembership:
    workspace = owner_workspace(db, workspace_id, actor, write=True)
    member = db.get(WorkspaceMembership, (workspace.id, str(target)))
    if member is None:
        raise HTTPException(404, "Member not found.")
    if member.role == "owner":
        raise HTTPException(409, "The workspace owner cannot be changed or removed.")
    return member


@router.patch("/{workspace_id}/members/{member_id}")
def change_role(
    workspace_id: UUID, member_id: UUID, payload: MemberRole,
    account_id: str = Depends(acting_account), db: Session = Depends(get_db),
):
    member = editable_member(db, workspace_id, account_id, member_id)
    member.role = payload.role
    result = member_view(member)
    db.commit()
    return result


@router.delete("/{workspace_id}/members/{member_id}", status_code=204)
def remove_member(
    workspace_id: UUID, member_id: UUID,
    account_id: str = Depends(acting_account), db: Session = Depends(get_db),
):
    db.delete(editable_member(db, workspace_id, account_id, member_id))
    db.commit()
    return Response(status_code=204)
