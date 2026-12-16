import json
import unicodedata
from pathlib import PurePosixPath
from tempfile import SpooledTemporaryFile
from typing import Literal
from urllib.parse import quote
from zipfile import ZIP_DEFLATED, ZipFile

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, Field, StrictBool
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from app.models import KnowledgeAttachment, KnowledgeBookmark, KnowledgeLink, Task, TaskChecklistItem
from app.services import MODEL_MAP, as_dict, uid
from app.workspace_data import get_copilot_db, get_data_db, lock_workspace, owned_add, owned_get, owned_select

router = APIRouter(prefix="/api/knowledge", tags=["knowledge"])
KnowledgeKind = Literal["research", "decisions", "ideas"]
LinkKind = Literal["research", "decisions", "ideas", "tasks", "milestones"]
KNOWLEDGE = {"research", "decisions", "ideas"}
LINKABLE = KNOWLEDGE | {"tasks", "milestones"}
MAX_FILE = 5 * 1024 * 1024
MAX_STORAGE = 50 * 1024 * 1024
FILE_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".txt", ".md"}


class BookmarkInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    bookmarked: StrictBool


class LinkInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: LinkKind
    id: str = Field(min_length=1, max_length=36)


def signed_workspace(db: Session) -> str:
    workspace_id = db.info.get("workspace_id")
    if not workspace_id:
        raise HTTPException(403, "Sign in and select a workspace.")
    return workspace_id


def require_record(db: Session, kind: str, record_id: str):
    signed_workspace(db)
    obj = owned_get(db, MODEL_MAP[kind][0], record_id)
    if not obj:
        raise HTTPException(404, "Record not found.")
    return obj


def link_endpoint(kind: str, record_id: str):
    return or_(
        (KnowledgeLink.first_kind == kind) & (KnowledgeLink.first_id == record_id),
        (KnowledgeLink.second_kind == kind) & (KnowledgeLink.second_id == record_id),
    )


def purge_extensions(db: Session, kind: str, record_id: str) -> None:
    if kind not in LINKABLE or db.info["workspace_id"] is None:
        return
    db.execute(delete(KnowledgeLink).where(
        KnowledgeLink.workspace_id == db.info["workspace_id"], link_endpoint(kind, record_id),
    ))
    if kind in KNOWLEDGE:
        for model in (KnowledgeBookmark, KnowledgeAttachment):
            db.execute(delete(model).where(
                model.workspace_id == db.info["workspace_id"], model.kind == kind, model.record_id == record_id,
            ))


@router.get("/bookmarks")
def list_bookmarks(db: Session = Depends(get_data_db)):
    signed_workspace(db)
    query = owned_select(db, KnowledgeBookmark, KnowledgeBookmark.kind, KnowledgeBookmark.record_id)
    items = db.execute(query.where(KnowledgeBookmark.account_id == db.info["account_id"]))
    return {"items": [{"kind": kind, "id": record_id} for kind, record_id in items]}


@router.put("/{kind}/{record_id}/bookmark")
def set_bookmark(kind: KnowledgeKind, record_id: str, payload: BookmarkInput, request: Request,
                 db: Session = Depends(get_copilot_db)):
    wid = signed_workspace(db)
    lock_workspace(request, db, read_only=True)
    require_record(db, kind, record_id)
    account = db.info["account_id"]
    current = db.get(KnowledgeBookmark, (wid, account, kind, record_id))
    if payload.bookmarked and not current:
        db.add(KnowledgeBookmark(workspace_id=wid, account_id=account, kind=kind, record_id=record_id))
    elif not payload.bookmarked and current:
        db.delete(current)
    db.commit()
    return {"bookmarked": payload.bookmarked}


def attachment_query(db: Session, kind: str, record_id: str, *columns):
    return owned_select(db, KnowledgeAttachment, *columns).where(
        KnowledgeAttachment.kind == kind, KnowledgeAttachment.record_id == record_id,
    )


@router.get("/{kind}/{record_id}/details")
def details(kind: LinkKind, record_id: str, db: Session = Depends(get_data_db)):
    record = require_record(db, kind, record_id)
    key = (kind, record_id)
    references = []
    for link in db.scalars(owned_select(db, KnowledgeLink).where(link_endpoint(*key)).order_by(KnowledgeLink.id)):
        first = (link.first_kind, link.first_id)
        other_kind, other_id = (link.second_kind, link.second_id) if first == key else first
        target = owned_get(db, MODEL_MAP[other_kind][0], other_id)
        if target:
            references.append({"link_id": link.id, "kind": other_kind, "id": other_id, "title": target.title})
    attachments = db.execute(attachment_query(
        db, kind, record_id, KnowledgeAttachment.id, KnowledgeAttachment.filename, KnowledgeAttachment.size,
    ).order_by(KnowledgeAttachment.filename, KnowledgeAttachment.id))
    bookmark = db.get(KnowledgeBookmark, (db.info["workspace_id"], db.info["account_id"], kind, record_id))
    return {"record": as_dict(record), "links": references,
            "attachments": [dict(row._mapping) for row in attachments], "bookmarked": bookmark is not None}


@router.post("/{kind}/{record_id}/links")
def add_link(kind: KnowledgeKind, record_id: str, payload: LinkInput, request: Request,
             db: Session = Depends(get_data_db)):
    lock_workspace(request, db)
    require_record(db, kind, record_id)
    target = require_record(db, payload.kind, payload.id)
    first, second = sorted([(kind, record_id), (payload.kind, payload.id)])
    if first == second:
        raise HTTPException(422, "Choose a different record.")
    query = owned_select(db, KnowledgeLink).where(
        KnowledgeLink.first_kind == first[0], KnowledgeLink.first_id == first[1],
        KnowledgeLink.second_kind == second[0], KnowledgeLink.second_id == second[1],
    )
    link = db.scalar(query)
    if link is None:
        link = KnowledgeLink(id=uid(), first_kind=first[0], first_id=first[1], second_kind=second[0], second_id=second[1])
        owned_add(db, link)
        db.flush()
    result = {"link_id": link.id, "kind": payload.kind, "id": target.id, "title": target.title}
    db.commit()
    return result


@router.delete("/{kind}/{record_id}/links/{link_id}", status_code=204)
def remove_link(kind: LinkKind, record_id: str, link_id: str, request: Request, db: Session = Depends(get_data_db)):
    lock_workspace(request, db)
    require_record(db, kind, record_id)
    link = db.scalar(owned_select(db, KnowledgeLink).where(KnowledgeLink.id == link_id, link_endpoint(kind, record_id)))
    if link is None:
        raise HTTPException(404, "Link not found.")
    db.delete(link)
    db.commit()
    return Response(status_code=204)


async def read_upload(request: Request, db: Session = Depends(get_data_db)) -> bytes:
    signed_workspace(db)
    content = bytearray()
    async for chunk in request.stream():
        if len(content) + len(chunk) > MAX_FILE:
            raise HTTPException(413, "Attachments may be up to 5 MiB.")
        content.extend(chunk)
    if not content:
        raise HTTPException(422, "Choose a nonempty file.")
    return bytes(content)


def check_file(filename: str, content: bytes) -> str:
    name = filename.strip()
    if not name or name.startswith(".") or any(
        char in '/\\:<>|?*"' or unicodedata.category(char).startswith("C") for char in name
    ):
        raise HTTPException(422, "Choose a file with a valid name.")
    extension = PurePosixPath(name).suffix.lower()
    if extension not in FILE_EXTENSIONS:
        raise HTTPException(415, "Use PDF, PNG, JPEG, text, or Markdown.")
    if extension in {".txt", ".md"}:
        try:
            value = content.decode("utf-8-sig")
            valid = all(char in "\t\r\n" or unicodedata.category(char) != "Cc" for char in value)
        except UnicodeError:
            valid = False
    elif extension == ".pdf":
        valid = content.startswith(b"%PDF-") and b"%%EOF" in content[-1024:]
    elif extension == ".png":
        valid = content.startswith(b"\x89PNG\r\n\x1a\n") and content.endswith(b"IEND\xaeB\x60\x82")
    else:
        valid = content.startswith(b"\xff\xd8\xff") and content.endswith(b"\xff\xd9")
    if not valid:
        raise HTTPException(415, "The file content does not match its extension.")
    return name


def disposition(filename: str) -> str:
    return f"attachment; filename*=UTF-8''{quote(filename, safe='')}"


@router.post("/{kind}/{record_id}/attachments", status_code=201)
def attach(kind: KnowledgeKind, record_id: str, request: Request,
           filename: str = Query(min_length=1, max_length=180),
           content: bytes = Depends(read_upload), db: Session = Depends(get_data_db)):
    name = check_file(filename, content)
    lock_workspace(request, db)
    require_record(db, kind, record_id)
    total = db.scalar(owned_select(db, KnowledgeAttachment, func.coalesce(func.sum(KnowledgeAttachment.size), 0)))
    if total + len(content) > MAX_STORAGE:
        raise HTTPException(413, "This workspace has reached its 50 MiB attachment limit.")
    item = KnowledgeAttachment(id=uid(), kind=kind, record_id=record_id, filename=name, size=len(content), content=content)
    owned_add(db, item)
    db.commit()
    return {"id": item.id, "filename": name, "size": len(content)}


def require_file(db: Session, kind: str, record_id: str, file_id: str):
    require_record(db, kind, record_id)
    item = db.scalar(attachment_query(db, kind, record_id).where(KnowledgeAttachment.id == file_id))
    if not item:
        raise HTTPException(404, "Attachment not found.")
    return item


@router.get("/{kind}/{record_id}/attachments/{file_id}")
def download(kind: KnowledgeKind, record_id: str, file_id: str, db: Session = Depends(get_data_db)):
    item = require_file(db, kind, record_id, file_id)
    return Response(item.content, media_type="application/octet-stream",
                    headers={"Content-Disposition": disposition(item.filename), "X-Content-Type-Options": "nosniff"})


@router.delete("/{kind}/{record_id}/attachments/{file_id}", status_code=204)
def remove_attachment(kind: KnowledgeKind, record_id: str, file_id: str, request: Request,
                      db: Session = Depends(get_data_db)):
    lock_workspace(request, db)
    db.delete(require_file(db, kind, record_id, file_id))
    db.commit()
    return Response(status_code=204)


def markdown_for(kind: str, row: dict) -> str:
    fields = {"research": ("kind", "url", "tags", "summary"),
              "ideas": ("category", "status", "tags", "description"),
              "decisions": ("tags", "context", "chosen_option", "rationale")}
    title = " ".join(row["title"].splitlines())
    parts = [f"# {title}"]
    for field in fields[kind]:
        if row[field]:
            parts.extend([f"## {field.replace('_', ' ').title()}", row[field]])
    return "\n\n".join(parts) + "\n"


@router.get("/{kind}/{record_id}/markdown")
def export_markdown(kind: KnowledgeKind, record_id: str, db: Session = Depends(get_data_db)):
    row = as_dict(require_record(db, kind, record_id))
    return Response(markdown_for(kind, row), media_type="text/markdown",
                    headers={"Content-Disposition": disposition(f"{kind}-{record_id}.md"),
                             "X-Content-Type-Options": "nosniff"})


@router.get("/export")
def export_workspace(db: Session = Depends(get_data_db)):
    signed_workspace(db)
    if db.info["workspace_role"] != "owner":
        raise HTTPException(403, "Only workspace owners can export the workspace.")
    records = {kind: [as_dict(row) for row in db.scalars(owned_select(db, model).order_by(model.id))]
               for kind, (model, _) in MODEL_MAP.items()}
    for task in records["tasks"]:
        task.pop("assignee_account_id", None)
    record_ids = {kind: {row["id"] for row in rows} for kind, rows in records.items()}
    task_ids = owned_select(db, Task, Task.id)
    records["task_checklists"] = [as_dict(row) for row in db.scalars(
        select(TaskChecklistItem).where(TaskChecklistItem.task_id.in_(task_ids))
    )]
    records["related_records"] = [as_dict(link) for link in db.scalars(owned_select(db, KnowledgeLink))
                                  if link.first_id in record_ids[link.first_kind]
                                  and link.second_id in record_ids[link.second_kind]]
    records["attachments"] = []
    output = SpooledTemporaryFile(max_size=1024 * 1024, mode="w+b")
    try:
        with ZipFile(output, "w", compression=ZIP_DEFLATED) as archive:
            for item in db.scalars(owned_select(db, KnowledgeAttachment).execution_options(yield_per=1)):
                if item.record_id in record_ids[item.kind]:
                    path = f"attachments/{item.id}/{item.filename}"
                    archive.writestr(path, item.content)
                    records["attachments"].append({"id": item.id, "kind": item.kind, "record_id": item.record_id,
                                                   "filename": item.filename, "size": item.size, "path": path})
            archive.writestr("workspace.json", json.dumps(records, ensure_ascii=False, indent=2))
        output.seek(0)
    except BaseException:
        output.close()
        raise

    def chunks():
        with output:
            while chunk := output.read(64 * 1024):
                yield chunk

    return StreamingResponse(chunks(), media_type="application/zip",
                             headers={"Content-Disposition": disposition("project-hq-workspace.zip")})
