import httpx

from app.ai_provider import GenerationRequest, ProviderError


class OllamaProvider:
    def generate(self, request: GenerationRequest) -> str:
        try:
            with httpx.Client(timeout=httpx.Timeout(75, connect=2), trust_env=False) as client:
                response = client.post("http://ollama:11434/api/chat", json={
                    "model": request.model,
                    "stream": False,
                    **({"format": "json"} if request.json_object else {}),
                    "messages": [
                        {"role": message.role, "content": message.content}
                        for message in request.messages
                    ],
                    "options": {
                        "temperature": 0.2, "num_ctx": 8192, "num_predict": request.max_output_tokens,
                    },
                    "keep_alive": "2m",
                })
                response.raise_for_status()
        except httpx.TimeoutException as error:
            raise ProviderError("timeout") from error
        except httpx.HTTPError as error:
            raise ProviderError("unavailable") from error

        try:
            answer = response.json()["message"]["content"]
            if not isinstance(answer, str) or not answer.strip():
                raise ValueError("Empty model reply")
        except (KeyError, TypeError, ValueError) as error:
            raise ProviderError("invalid_response") from error
        return answer.strip()
