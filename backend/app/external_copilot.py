import os
from collections import deque
from threading import Lock
from time import monotonic
from typing import Literal

from fastapi import HTTPException

from app.ai_provider import GenerationRequest, ProviderError, TextProvider
from app.cloud_providers import GeminiProvider, OpenAIProvider

ExternalName = Literal["openai", "gemini"]
MAX_INPUT_BYTES = 24_000


class UsageGate:
    """A rolling request limit and one in-flight call per provider in this process."""

    def __init__(self):
        self._started: deque[float] = deque()
        self._lock = Lock()
        self._busy = False

    def generate(self, provider: TextProvider, request: GenerationRequest, per_minute: int) -> str:
        if sum(len(message.content.encode("utf-8")) for message in request.messages) > MAX_INPUT_BYTES:
            raise ProviderError("limit")
        with self._lock:
            now = monotonic()
            while self._started and self._started[0] <= now - 60:
                self._started.popleft()
            if self._busy or len(self._started) >= per_minute:
                raise ProviderError("limit")
            self._started.append(now)
            self._busy = True
        try:
            return provider.generate(request)
        finally:
            with self._lock:
                self._busy = False


PROVIDERS = {"openai": OpenAIProvider, "gemini": GeminiProvider}
GATES = {name: UsageGate() for name in PROVIDERS}


class LimitedProvider:
    def __init__(self, name: ExternalName, provider: TextProvider, per_minute: int):
        self._gate = GATES[name]
        self._provider = provider
        self._per_minute = per_minute

    def generate(self, request: GenerationRequest) -> str:
        return self._gate.generate(self._provider, request, self._per_minute)


def bounded_setting(name: str, default: str, minimum: int, maximum: int) -> int:
    value = int(os.getenv(name, default))
    if not minimum <= value <= maximum:
        raise ValueError
    return value


def external_provider(name: ExternalName, workspace_id: str, role: str) -> tuple[TextProvider, str, int]:
    if os.getenv("PROJECT_HQ_EXTERNAL_AI_ENABLED") != "1":
        raise HTTPException(503, "External Copilot is disabled.")
    if workspace_id != os.getenv("PROJECT_HQ_EXTERNAL_AI_WORKSPACE_ID") or role not in ("owner", "editor"):
        raise HTTPException(403, "External Copilot is unavailable for your workspace or role.")

    prefix = name.upper()
    key = os.getenv(f"PROJECT_HQ_{prefix}_API_KEY", "").strip()
    model = os.getenv(f"PROJECT_HQ_{prefix}_MODEL", "").strip()
    if not key or not model:
        raise HTTPException(503, "The selected AI provider needs a server-side API key and model.")
    return configure_external_provider(name, key, model)


def configure_external_provider(
    name: ExternalName, key: str, model: str, *, managed: bool = False,
) -> tuple[TextProvider, str, int]:
    try:
        timeout = bounded_setting("PROJECT_HQ_EXTERNAL_AI_TIMEOUT_SECONDS", "30", 1, 90)
        if not managed:
            per_minute = bounded_setting("PROJECT_HQ_EXTERNAL_AI_REQUESTS_PER_MINUTE", "6", 1, 60)
        output_tokens = bounded_setting("PROJECT_HQ_EXTERNAL_AI_MAX_OUTPUT_TOKENS", "1024", 256, 4096)
    except ValueError:
        raise HTTPException(503, "External Copilot limits are misconfigured.") from None
    adapter = PROVIDERS[name](key, timeout)
    if managed:
        return adapter, model, output_tokens
    return LimitedProvider(name, adapter, per_minute), model, output_tokens


def external_error(error: ProviderError) -> HTTPException:
    status, message = {
        "timeout": (504, "The selected provider took too long."),
        "unavailable": (503, "The selected provider is temporarily unavailable."),
        "invalid_response": (502, "The selected provider returned an incomplete or unreadable answer."),
        "credentials": (503, "The selected provider rejected its API key or denied access."),
        "quota": (429, "The provider is rate-limited or its API quota is exhausted."),
        "configuration": (503, "Check the selected provider's model and server configuration."),
        "refused": (422, "The provider declined to answer this request."),
        "limit": (429, "The request exceeds the external Copilot input, rate, or concurrency limit."),
    }[error.kind]
    return HTTPException(status, message)
