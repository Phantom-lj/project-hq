import json
import unittest
from unittest.mock import Mock, patch

import httpx

from app.ai_provider import GenerationRequest, Message, ProviderError
from app.cloud_providers import GeminiProvider, OpenAIProvider
from app.external_copilot import UsageGate


REQUEST = GenerationRequest("test-model", (Message("system", "Rules"), Message("user", "Fixture")), 420)


class CloudProviderTest(unittest.TestCase):
    def test_openai_uses_responses_api_without_provider_side_storage(self):
        def respond(request):
            self.assertEqual(str(request.url), "https://api.openai.com/v1/responses")
            self.assertEqual(request.headers["Authorization"], "Bearer disposable")
            payload = json.loads(request.content)
            self.assertEqual(payload, {
                "model": "test-model", "store": False, "max_output_tokens": 420,
                "input": [{"role": "system", "content": "Rules"}, {"role": "user", "content": "Fixture"}],
            })
            return httpx.Response(200, json={"status": "completed", "output": [
                {"type": "reasoning"},
                {"type": "message", "content": [{"type": "output_text", "text": "Answer"}]},
            ]})

        with patch("app.cloud_providers.httpx.Client", return_value=httpx.Client(transport=httpx.MockTransport(respond))):
            self.assertEqual(OpenAIProvider("disposable", 8).generate(REQUEST), "Answer")

    def test_gemini_uses_generate_content_and_returns_only_visible_text(self):
        def respond(request):
            self.assertEqual(str(request.url), "https://generativelanguage.googleapis.com/v1beta/models/test-model:generateContent")
            self.assertEqual(request.headers["x-goog-api-key"], "disposable")
            self.assertEqual(json.loads(request.content), {
                "systemInstruction": {"parts": [{"text": "Rules"}]},
                "contents": [{"role": "user", "parts": [{"text": "Fixture"}]}],
                "generationConfig": {"maxOutputTokens": 420},
            })
            return httpx.Response(200, json={"candidates": [{
                "finishReason": "STOP", "content": {"parts": [{"thought": True, "text": "Hidden"}, {"text": "Answer"}]},
            }]})

        with patch("app.cloud_providers.httpx.Client", return_value=httpx.Client(transport=httpx.MockTransport(respond))):
            self.assertEqual(GeminiProvider("disposable", 8).generate(REQUEST), "Answer")

    def test_provider_failures_are_normalized(self):
        def timeout(request):
            raise httpx.ReadTimeout("private provider detail", request=request)

        bad_key = {"error": {"details": [{"reason": "API_KEY_INVALID"}]}}
        cases = [
            (GeminiProvider, timeout, "timeout"),
            (GeminiProvider, lambda req: httpx.Response(403, json={"error": "revoked"}), "credentials"),
            (OpenAIProvider, lambda req: httpx.Response(401, json={"error": {"message": "revoked"}}), "credentials"),
            (OpenAIProvider, lambda req: httpx.Response(503), "unavailable"),
            (OpenAIProvider, lambda req: httpx.Response(401, json={"error": "secret"}), "credentials"),
            (GeminiProvider, lambda req: httpx.Response(400, json=bad_key), "credentials"),
            (OpenAIProvider, lambda req: httpx.Response(429), "quota"),
            (GeminiProvider, lambda req: httpx.Response(503), "unavailable"),
            (OpenAIProvider, timeout, "timeout"),
            (GeminiProvider, lambda req: httpx.Response(404, json={"error": {}}), "configuration"),
            (GeminiProvider, lambda req: httpx.Response(200, json={"promptFeedback": {"blockReason": "SAFETY"}}), "refused"),
            (OpenAIProvider, lambda req: httpx.Response(200, json={"status": "incomplete", "output": []}), "invalid_response"),
        ]
        for provider, responder, kind in cases:
            with self.subTest(provider=provider, kind=kind):
                client = httpx.Client(transport=httpx.MockTransport(responder))
                with patch("app.cloud_providers.httpx.Client", return_value=client), self.assertRaises(ProviderError) as error:
                    provider("disposable", 8).generate(REQUEST)
                self.assertEqual(str(error.exception), kind)

    def test_usage_gate_counts_failed_calls_and_recovers_after_window(self):
        gate = UsageGate()
        provider = Mock()
        provider.generate.side_effect = [ProviderError("timeout"), "Answer"]
        with patch("app.external_copilot.monotonic", side_effect=[10, 12, 70]):
            with self.assertRaisesRegex(ProviderError, "timeout"):
                gate.generate(provider, REQUEST, 1)
            with self.assertRaisesRegex(ProviderError, "limit"):
                gate.generate(provider, REQUEST, 1)
            self.assertEqual(gate.generate(provider, REQUEST, 1), "Answer")
        oversized = GenerationRequest("test-model", (Message("user", "é" * 12_001),), 420)
        with self.assertRaisesRegex(ProviderError, "limit"):
            gate.generate(provider, oversized, 1)
        self.assertEqual(provider.generate.call_count, 2)

    def test_usage_gate_rejects_overlapping_calls(self):
        gate = UsageGate()
        provider = Mock()

        def reply(request):
            with self.assertRaisesRegex(ProviderError, "limit"):
                gate.generate(provider, request, 6)
            return "Answer"

        provider.generate.side_effect = reply
        self.assertEqual(gate.generate(provider, REQUEST, 6), "Answer")
        provider.generate.assert_called_once()
