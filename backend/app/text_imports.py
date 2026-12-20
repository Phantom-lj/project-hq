from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import managed_ai
from app.ai_provider import TextProvider
from app.copilot import get_provider
from app.copilot_chat import authorized_project, available_providers
from app.copilot_proposals import Approval, DraftRequest, apply_draft, discard_draft, draft_view, extract_items
from app.models import ProjectTextImport, ResearchItem
from app.record_writes import create_record
from app.schemas import ResearchCreate
from app.workspace_ai import ProviderName, workspace_external_provider
from app.workspace_data import get_data_db, lock_workspace, owned_get, owned_select

router = APIRouter(prefix="/api/copilot/projects/{project_id}/imports")
MAX_IMPORT_BYTES = 16_000


class ImportRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: str = Field(min_length=1, max_length=260)
    format: Literal["text", "markdown"]
    content: str = Field(min_length=1, max_length=MAX_IMPORT_BYTES)

    @field_validator("title", "content")
    @classmethod
    def valid_text(cls, value: str) -> str:
        if not value.strip() or "\x00" in value:
            raise ValueError("Enter nonempty text without null characters.")
        try:
            encoded = value.encode("utf-8")
        except UnicodeError:
            raise ValueError("Enter valid UTF-8 text.") from None
        if len(encoded) > MAX_IMPORT_BYTES:
            raise ValueError("Imported text must be at most 16,000 UTF-8 bytes.")
        return value


class ImportDraftRequest(DraftRequest):
    provider: ProviderName | None = None
    managed_model_id: str | None = Field(default=None, min_length=1, max_length=64)

    @model_validator(mode="after")
    def one_provider(self):
        if (self.provider is None) == (self.managed_model_id is None):
            raise ValueError("Select one AI model.")
        return self


def authorize_import(db: Session, project_id: str) -> None:
    authorized_project(db, project_id)
    if db.info["workspace_role"] not in ("owner", "editor"):
        raise HTTPException(403, "Only workspace owners and editors can manage imports.")


def import_source(db: Session, project_id: str, research_id: str, *, lock_record=False):
    authorize_import(db, project_id)
    query = owned_select(db, ResearchItem).where(ResearchItem.id == research_id, ResearchItem.project_id == project_id)
    record = db.scalar(query.with_for_update() if lock_record else query)
    if not record:
        raise HTTPException(404, "Import not found.")
    entry = db.get(ProjectTextImport, research_id)
    if not entry or entry.account_id != db.info["account_id"]:
        raise HTTPException(404, "Import not found.")
    return entry, record


def import_view(entry: ProjectTextImport, record: ResearchItem) -> dict:
    return {
        "id": record.id, "title": record.title, "format": entry.format, "content": record.summary,
        "provider": entry.provider, "managed_model_id": entry.managed_model_id, "model": entry.model,
        "proposal": draft_view(entry) if entry.status != "saved" else None,
    }


@router.get("")
def list_imports(project_id: str, db: Session = Depends(get_data_db)):
    authorize_import(db, project_id)
    query = owned_select(db, ResearchItem, ResearchItem.id, ResearchItem.title).join(
        ProjectTextImport, ProjectTextImport.research_id == ResearchItem.id,
    ).where(
        ResearchItem.project_id == project_id, ProjectTextImport.account_id == db.info["account_id"],
    ).order_by(ResearchItem.created_at.desc(), ResearchItem.id)
    return {"items": [{"id": row.id, "title": row.title} for row in db.execute(query)]}


@router.post("", status_code=201)
def save_import(project_id: str, payload: ImportRequest, db: Session = Depends(get_data_db)):
    authorize_import(db, project_id)
    data = create_record(db, ResearchItem, ResearchCreate(
        title=payload.title.strip(), summary=payload.content, project_id=project_id,
        kind="Imported Markdown" if payload.format == "markdown" else "Imported text",
    ), "research")
    entry = ProjectTextImport(
        research_id=data["id"], account_id=db.info["account_id"], format=payload.format, status="saved", items=[],
    )
    db.add(entry)
    db.commit()
    return import_view(entry, owned_get(db, ResearchItem, data["id"]))


@router.get("/{research_id}")
def read_import(project_id: str, research_id: str, db: Session = Depends(get_data_db)):
    return import_view(*import_source(db, project_id, research_id))


@router.post("/{research_id}/proposal")
def draft_import(
    project_id: str, research_id: str, payload: ImportDraftRequest, request: Request,
    db: Session = Depends(get_data_db), adapter: TextProvider = Depends(get_provider),
):
    entry, record = import_source(db, project_id, research_id)
    if entry.status != "saved":
        return draft_view(entry)
    provider = payload.provider
    managed_id = payload.managed_model_id
    if managed_id:
        managed = managed_ai.require_model(db, managed_id)
        provider = managed.provider
        adapter, model, tokens = managed_ai.resolve(db, managed, payload.allow_external)
    else:
        models = available_providers(db)[1]
        if provider not in models:
            raise HTTPException(403, "This provider is unavailable for your workspace or role.")
        if provider == "ollama":
            model, tokens = models[provider], 1200
        else:
            if not payload.allow_external:
                raise HTTPException(422, "Confirm before sending the imported text to the external provider.")
            adapter, model, tokens = workspace_external_provider(
                db, provider, db.info["workspace_id"], db.info["workspace_role"],
            )
    content, version = record.summary, record.updated_at.isoformat()
    if not content.strip() or len(content.encode("utf-8")) > MAX_IMPORT_BYTES:
        raise HTTPException(422, "This source needs nonempty text within the import size limit.")
    db.rollback()
    items = extract_items(adapter, model, tokens, content)
    lock_workspace(request, db)
    entry, record = import_source(db, project_id, research_id, lock_record=True)
    if entry.status == "saved":
        if managed_id:
            managed_ai.require_model(db, managed_id, expected=(provider, model))
        if version != record.updated_at.isoformat():
            raise HTTPException(409, "The imported record changed. Reload it before extracting proposals.")
        entry.provider, entry.source_version, entry.items, entry.status = provider, version, items, "draft"
        entry.managed_model_id, entry.model = managed_id, model
        db.commit()
    return draft_view(entry)


@router.delete("/{research_id}/proposal")
def discard_import(project_id: str, research_id: str, request: Request, db: Session = Depends(get_data_db)):
    lock_workspace(request, db)
    entry, _ = import_source(db, project_id, research_id)
    return discard_draft(db, entry)


@router.post("/{research_id}/proposal/approve")
def approve_import(
    project_id: str, research_id: str, payload: Approval, request: Request,
    db: Session = Depends(get_data_db),
):
    if not payload.confirmed:
        raise HTTPException(422, "Explicit approval is required.")
    lock_workspace(request, db)
    entry, record = import_source(db, project_id, research_id, lock_record=True)
    if entry.status == "draft" and entry.source_version != record.updated_at.isoformat():
        raise HTTPException(409, "The imported record changed after extraction. Discard this proposal.")
    if any(item.target_id == research_id for item in payload.items):
        raise HTTPException(422, "Keep the imported original as a separate record.")
    return apply_draft(db, entry, payload, entry.provider, f"imported research {research_id}")
