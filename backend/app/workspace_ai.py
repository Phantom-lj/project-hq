import os
from typing import Literal
from uuid import UUID

from cryptography.fernet import Fernet, InvalidToken
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, SecretStr, ValidationError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.ai_provider import GenerationRequest, Message, ProviderError
from app.database import get_db
from app.external_copilot import ExternalName, configure_external_provider, external_error, external_provider
from app.managed_ai import configured_catalog
from app.models import WorkspaceAIProvider, WorkspaceAISettings
from app.ollama_provider import OllamaProvider
from app.workspaces import acting_account, owner_workspace

ProviderName = Literal["ollama", "openai", "gemini"]
router = APIRouter(prefix="/api/workspaces/{workspace_id}/ai", tags=["workspace AI"])


class PolicyInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    default_provider: ProviderName
    external_enabled: bool


class ProviderInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    model: str = Field(min_length=1, max_length=128, pattern=r"^[a-zA-Z0-9._:-]+$")
    api_key: SecretStr | None = Field(default=None, min_length=1, max_length=2048)


def cipher() -> Fernet:
    try:
        return Fernet(os.getenv("PROJECT_HQ_AI_ENCRYPTION_KEY", ""))
    except (TypeError, ValueError):
        raise HTTPException(503, "The server needs a valid AI encryption key.") from None


def seal_key(workspace_id: str, provider: str, key: str) -> str:
    return cipher().encrypt(f"{workspace_id}:{provider}:{key}".encode()).decode("ascii")


def stored_key(config: WorkspaceAIProvider) -> str:
    if not config.encrypted_key:
        raise HTTPException(503, "Save an API key for this provider first.")
    prefix = f"{config.workspace_id}:{config.provider}:"
    try:
        data = cipher().decrypt(config.encrypted_key.encode("ascii")).decode()
        if data.startswith(prefix):
            return data[len(prefix):]
    except (InvalidToken, UnicodeError):
        pass
    raise HTTPException(503, "The saved API key could not be read. Check the encryption key or replace the credential.")


def local_model(db: Session, workspace_id: str) -> str:
    config = db.get(WorkspaceAIProvider, (workspace_id, "ollama"))
    return config.model if config else os.getenv("PROJECT_HQ_COPILOT_MODEL", "").strip()


def workspace_external_provider(db: Session, name: ExternalName, workspace_id: str, role: str):
    policy = db.get(WorkspaceAISettings, workspace_id)
    if policy is None:
        return external_provider(name, workspace_id, role)
    if not policy.external_enabled:
        raise HTTPException(503, "External Copilot is disabled for this workspace.")
    if role not in ("owner", "editor"):
        raise HTTPException(403, "External Copilot is unavailable for your role.")
    config = db.get(WorkspaceAIProvider, (workspace_id, name))
    if config is None:
        raise HTTPException(503, "Configure this provider in workspace AI settings first.")
    return configure_external_provider(name, stored_key(config), config.model)


def view(db: Session, workspace_id: str):
    policy = db.get(WorkspaceAISettings, workspace_id)
    configs = {config.provider: config for config in db.scalars(select(WorkspaceAIProvider).where(
        WorkspaceAIProvider.workspace_id == workspace_id,
    ))}
    return {
        "default_provider": policy.default_provider if policy else "ollama",
        "external_enabled": policy.external_enabled if policy else bool(configured_catalog()),
        "providers": {
            name: {
                "model": configs[name].model if name in configs else (
                    os.getenv("PROJECT_HQ_COPILOT_MODEL", "").strip() if name == "ollama" else ""
                ),
                "has_key": bool(name in configs and configs[name].encrypted_key),
            } for name in ("ollama", "openai", "gemini")
        },
    }


def ensure_policy(db: Session, workspace_id: str) -> WorkspaceAISettings:
    policy = db.get(WorkspaceAISettings, workspace_id)
    if policy is None:
        policy = WorkspaceAISettings(workspace_id=workspace_id, external_enabled=bool(configured_catalog()))
        db.add(policy)
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            raise HTTPException(409, "AI settings were changed in another request. Reload and try again.") from None
    return policy


def commit_settings(db: Session, workspace_id: str):
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "AI settings were changed in another request. Reload and try again.") from None
    return view(db, workspace_id)


@router.get("")
def get_settings(workspace_id: UUID, account_id: str = Depends(acting_account), db: Session = Depends(get_db)):
    workspace = owner_workspace(db, workspace_id, account_id)
    return view(db, workspace.id)


@router.put("")
def save_policy(
    workspace_id: UUID, payload: PolicyInput, account_id: str = Depends(acting_account),
    db: Session = Depends(get_db),
):
    workspace = owner_workspace(db, workspace_id, account_id, write=True)
    if payload.default_provider != "ollama" and payload.external_enabled:
        config = db.get(WorkspaceAIProvider, (workspace.id, payload.default_provider))
        if not config or not config.encrypted_key:
            raise HTTPException(422, "Save a model and API key for the default provider first.")
    policy = ensure_policy(db, workspace.id)
    policy.default_provider = payload.default_provider
    policy.external_enabled = payload.external_enabled
    return commit_settings(db, workspace.id)


async def provider_input(request: Request) -> ProviderInput:
    # Validation errors for this endpoint must never include submitted values.
    try:
        return ProviderInput.model_validate(await request.json())
    except (ValidationError, ValueError):
        raise HTTPException(422, "Enter a valid model ID and API key.") from None


@router.put("/providers/{provider}")
def save_provider(
    workspace_id: UUID, provider: ProviderName, account_id: str = Depends(acting_account),
    payload: ProviderInput = Depends(provider_input), db: Session = Depends(get_db),
):
    workspace = owner_workspace(db, workspace_id, account_id, write=True)
    key = payload.api_key.get_secret_value().strip() if payload.api_key else None
    if payload.api_key and (provider == "ollama" or not key or not key.isascii() or any(c.isspace() for c in key)):
        raise HTTPException(422, "Enter a valid external provider API key.")
    token = seal_key(workspace.id, provider, key) if key else None
    ensure_policy(db, workspace.id)
    config = db.get(WorkspaceAIProvider, (workspace.id, provider))
    if config is None:
        config = WorkspaceAIProvider(workspace_id=workspace.id, provider=provider)
        db.add(config)
    config.model = payload.model
    if token:
        config.encrypted_key = token
    return commit_settings(db, workspace.id)


@router.delete("/providers/{provider}/key")
def remove_key(
    workspace_id: UUID, provider: ExternalName, account_id: str = Depends(acting_account),
    db: Session = Depends(get_db),
):
    workspace = owner_workspace(db, workspace_id, account_id, write=True)
    config = db.get(WorkspaceAIProvider, (workspace.id, provider))
    if config:
        config.encrypted_key = None
    return commit_settings(db, workspace.id)


@router.post("/providers/{provider}/test")
def test_connection(
    workspace_id: UUID, provider: ProviderName, account_id: str = Depends(acting_account),
    db: Session = Depends(get_db),
):
    workspace = owner_workspace(db, workspace_id, account_id)
    if provider == "ollama":
        adapter, model, tokens = OllamaProvider(), local_model(db, workspace.id), 64
        if not model:
            raise HTTPException(503, "Save an Ollama model first.")
    else:
        config = db.get(WorkspaceAIProvider, (workspace.id, provider))
        if config is None:
            raise HTTPException(503, "Save a model and key before testing this provider.")
        adapter, model, tokens = configure_external_provider(provider, stored_key(config), config.model)
    db.rollback()
    try:
        adapter.generate(GenerationRequest(model, (Message("user", "Reply with the word ready."),), tokens))
    except ProviderError as error:
        raise external_error(error) from None
    return {"ok": True}
