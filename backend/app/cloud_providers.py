import re

import httpx

from app.ai_provider import GenerationRequest, ProviderError


def post_json(url: str, headers: dict, payload: dict, timeout: float) -> dict:
    try:
        with httpx.Client(timeout=httpx.Timeout(timeout, connect=min(5, timeout)), trust_env=False) as client:
            response = client.post(url, headers=headers, json=payload)
    except httpx.TimeoutException:
        raise ProviderError("timeout") from None
    except httpx.HTTPError:
        raise ProviderError("unavailable") from None

    if response.status_code in (401, 403):
        raise ProviderError("credentials")
    if response.status_code == 429:
        raise ProviderError("quota")
    if response.status_code >= 500:
        raise ProviderError("unavailable")
    try:
        body = response.json()
    except ValueError:
        raise ProviderError("invalid_response") from None
    if not isinstance(body, dict):
        raise ProviderError("invalid_response")
    if not response.is_success:
        error = body.get("error")
        details = error.get("details") if isinstance(error, dict) else None
        if isinstance(details, list) and any(
            isinstance(item, dict) and item.get("reason") in ("API_KEY_INVALID", "API_KEY_EXPIRED")
            for item in details
        ):
            raise ProviderError("credentials")
        raise ProviderError("configuration")
    return body


class OpenAIProvider:
    def __init__(self, key: str, timeout: float):
        self._key = key
        self._timeout = timeout

    def generate(self, request: GenerationRequest) -> str:
        body = post_json("https://api.openai.com/v1/responses", {"Authorization": f"Bearer {self._key}"}, {
            "model": request.model,
            "store": False,
            **({"text": {"format": {"type": "json_object"}}} if request.json_object else {}),
            "max_output_tokens": request.max_output_tokens,
            "input": [{"role": item.role, "content": item.content} for item in request.messages],
        }, self._timeout)
        try:
            parts = [part for item in body["output"] if item["type"] == "message" for part in item["content"]]
            if any(part["type"] == "refusal" for part in parts):
                raise ProviderError("refused")
            answer = "".join(part["text"] for part in parts if part["type"] == "output_text").strip()
            if body["status"] == "completed" and answer:
                return answer
        except (KeyError, TypeError):
            pass
        raise ProviderError("invalid_response")


class GeminiProvider:
    def __init__(self, key: str, timeout: float):
        self._key = key
        self._timeout = timeout

    def generate(self, request: GenerationRequest) -> str:
        # The model is a resource name segment, never a host, path, or query string.
        if not re.fullmatch(r"[A-Za-z0-9._-]{1,128}", request.model):
            raise ProviderError("configuration")
        body = post_json(
            f"https://generativelanguage.googleapis.com/v1beta/models/{request.model}:generateContent",
            {"x-goog-api-key": self._key},
            {
                "systemInstruction": {"parts": [
                    {"text": item.content} for item in request.messages if item.role == "system"
                ]},
                "contents": [
                    {"role": "model" if item.role == "assistant" else "user", "parts": [{"text": item.content}]}
                    for item in request.messages if item.role != "system"
                ],
                "generationConfig": {
                    "maxOutputTokens": request.max_output_tokens,
                    **({"responseMimeType": "application/json"} if request.json_object else {}),
                },
            },
            self._timeout,
        )
        try:
            if body.get("promptFeedback", {}).get("blockReason"):
                raise ProviderError("refused")
            candidate = body["candidates"][0]
            reason = candidate["finishReason"]
            if reason in ("SAFETY", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII", "RECITATION"):
                raise ProviderError("refused")
            answer = "".join(
                part.get("text", "") for part in candidate["content"]["parts"] if not part.get("thought")
            ).strip()
            if reason == "STOP" and answer:
                return answer
        except (AttributeError, IndexError, KeyError, TypeError):
            pass
        raise ProviderError("invalid_response")
