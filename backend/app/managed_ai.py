import os
from collections import deque
from pathlib import Path
from threading import Lock
from time import monotonic
from typing import Annotated

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, ValidationError
from sqlalchemy.orm import Session

from app.ai_provider import GenerationRequest, ProviderError, TextProvider
from app.external_copilot import MAX_INPUT_BYTES, ExternalName, bounded_setting, configure_external_provider
from app.models import WorkspaceAISettings


class ManagedModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    id: str = Field(min_length=1, max_length=64, pattern=r"^[a-z0-9][a-z0-9_-]*$")
    provider: ExternalName
    model: str = Field(min_length=1, max_length=128, pattern=r"^[a-zA-Z0-9._:-]+$")
    label: str = Field(min_length=1, max_length=80)


CATALOG = TypeAdapter(Annotated[list[ManagedModel], Field(max_length=32)])


def managed_key(provider: ExternalName) -> str:
    setting = f"PROJECT_HQ_MANAGED_{provider.upper()}_API_KEY"
    filename = os.getenv(f"{setting}_FILE")
    try:
        if filename:
            with Path(filename).open(encoding="ascii") as secret:
                value = secret.read(2049).strip()
        else:
            value = os.getenv(setting, "").strip()
    except (OSError, ValueError):
        return ""
    if len(value) > 2048 or not value.isascii() or any(char.isspace() for char in value):
        return ""
    return value


def managed_catalog(db: Session) -> dict[str, ManagedModel]:
    workspace_id = db.info["workspace_id"]
    if not workspace_id or db.info["workspace_role"] not in ("owner", "editor"):
        return {}
    policy = db.get(WorkspaceAISettings, workspace_id)
    if policy and not policy.external_enabled:
        return {}
    return configured_catalog()


def configured_catalog() -> dict[str, ManagedModel]:
    try:
        entries = CATALOG.validate_json(os.getenv("PROJECT_HQ_MANAGED_AI_CATALOG", "[]"))
    except ValidationError:
        return {}
    if len({entry.id for entry in entries}) != len(entries):
        return {}
    enabled = {name for name in ("openai", "gemini") if managed_key(name)}
    return {entry.id: entry for entry in entries if entry.provider in enabled}


class ManagedUsage:
    """Account and server limits shared across models in one API process."""

    def __init__(self):
        self._lock = Lock()
        self._recent: deque[tuple[float, str]] = deque()
        self._counts: dict[str, int] = {}
        self._active: set[str] = set()

    def generate(
        self, account: str, adapter: TextProvider, request: GenerationRequest,
        per_minute: int, max_active: int, server_per_minute: int = 60,
    ) -> str:
        if sum(len(message.content.encode("utf-8")) for message in request.messages) > MAX_INPUT_BYTES:
            raise HTTPException(422, "The managed AI request contains too much input.")
        with self._lock:
            now = monotonic()
            while self._recent and self._recent[0][0] <= now - 60:
                _, expired = self._recent.popleft()
                self._counts[expired] -= 1
                if not self._counts[expired]:
                    del self._counts[expired]
            if account in self._active:
                raise HTTPException(429, "You already have a managed AI request in progress.")
            if self._counts.get(account, 0) >= per_minute:
                raise HTTPException(429, "Your managed AI request limit was reached. Try again shortly.")
            if len(self._recent) >= server_per_minute:
                raise HTTPException(429, "The application's managed AI request limit was reached. Try again shortly.")
            if len(self._active) >= max_active:
                raise HTTPException(429, "Managed AI is busy. Try again shortly.")
            self._recent.append((now, account))
            self._counts[account] = self._counts.get(account, 0) + 1
            self._active.add(account)
        try:
            reply = adapter.generate(request)
            if len(reply.encode("utf-8")) > 32_000:
                raise ProviderError("invalid_response")
            return reply
        finally:
            with self._lock:
                self._active.remove(account)


USAGE = ManagedUsage()


class ManagedProvider:
    def __init__(self, account: str, adapter: TextProvider, per_minute: int, concurrent: int, server_per_minute: int):
        self.account = account
        self.adapter = adapter
        self.per_minute = per_minute
        self.concurrent = concurrent
        self.server_per_minute = server_per_minute

    def generate(self, request: GenerationRequest) -> str:
        return USAGE.generate(self.account, self.adapter, request, self.per_minute, self.concurrent, self.server_per_minute)


def require_model(db: Session, model_id: str, *, expected: tuple[str, str | None] | None = None) -> ManagedModel:
    entry = managed_catalog(db).get(model_id)
    if entry is None:
        raise HTTPException(403, "This managed model is unavailable for your workspace or role.")
    if expected is not None and expected != (entry.provider, entry.model):
        raise HTTPException(409, "This managed model changed. Select a model in a new conversation.")
    return entry


def resolve(db: Session, entry: ManagedModel, consent: bool) -> tuple[TextProvider, str, int]:
    if not consent:
        raise HTTPException(422, "Confirm before sending data to the external provider.")
    key = managed_key(entry.provider)
    if not key:
        raise HTTPException(503, "The selected managed provider is unavailable.")
    try:
        per_minute = bounded_setting("PROJECT_HQ_MANAGED_AI_REQUESTS_PER_MINUTE", "6", 1, 60)
        concurrent = bounded_setting("PROJECT_HQ_MANAGED_AI_MAX_CONCURRENT", "2", 1, 16)
        server_per_minute = bounded_setting("PROJECT_HQ_MANAGED_AI_TOTAL_REQUESTS_PER_MINUTE", "60", 1, 600)
    except ValueError:
        raise HTTPException(503, "Managed AI limits are misconfigured.") from None
    adapter, _, tokens = configure_external_provider(entry.provider, key, entry.model, managed=True)
    return ManagedProvider(db.info["account_id"], adapter, per_minute, concurrent, server_per_minute), entry.model, tokens
