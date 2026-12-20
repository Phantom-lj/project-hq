from dataclasses import dataclass
from typing import Literal, Protocol


@dataclass(frozen=True)
class Message:
    role: Literal["system", "user", "assistant"]
    content: str


@dataclass(frozen=True)
class GenerationRequest:
    model: str
    messages: tuple[Message, ...]
    max_output_tokens: int
    json_object: bool = False


class ProviderError(Exception):
    def __init__(self, kind: Literal[
        "timeout", "unavailable", "invalid_response", "credentials",
        "quota", "configuration", "refused", "limit",
    ]):
        super().__init__(kind)
        self.kind = kind


class TextProvider(Protocol):
    def generate(self, request: GenerationRequest) -> str:
        """Return generated text or raise ProviderError."""
        ...
