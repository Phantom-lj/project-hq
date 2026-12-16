import unittest
from unittest.mock import Mock, patch

from fastapi import HTTPException

from app.ai_provider import GenerationRequest, Message, ProviderError
from app.managed_ai import ManagedUsage


class ManagedUsageTest(unittest.TestCase):
    def test_server_rate_limit_and_input_output_bounds(self):
        usage = ManagedUsage()
        adapter = Mock()
        request = GenerationRequest("fixture-model", (), 256)
        oversized = GenerationRequest("fixture-model", (Message("user", "é" * 12_001),), 256)
        with self.assertRaisesRegex(HTTPException, "too much input"):
            usage.generate("alice", adapter, oversized, 6, 2)
        adapter.generate.assert_not_called()
        adapter.generate.return_value = "é" * 16_001
        with self.assertRaisesRegex(ProviderError, "invalid_response"):
            usage.generate("alice", adapter, request, 6, 2, server_per_minute=1)
        with self.assertRaisesRegex(HTTPException, "application's managed AI request limit"):
            usage.generate("bob", adapter, request, 6, 2, server_per_minute=1)
        adapter.generate.assert_called_once()

    def test_concurrency_and_failures_release_slots_and_count_toward_limit(self):
        usage = ManagedUsage()
        adapter = Mock()
        request = GenerationRequest("fixture-model", (), 256)

        def while_active(_request):
            for account, message in (("alice", "in progress"), ("bob", "busy")):
                with self.assertRaisesRegex(HTTPException, message):
                    usage.generate(account, adapter, request, per_minute=1, max_active=1)
            raise ProviderError("timeout")

        adapter.generate.side_effect = while_active
        with patch("app.managed_ai.monotonic", return_value=10):
            with self.assertRaisesRegex(ProviderError, "timeout"):
                usage.generate("alice", adapter, request, per_minute=1, max_active=1)
            with self.assertRaisesRegex(HTTPException, "request limit"):
                usage.generate("alice", adapter, request, per_minute=1, max_active=1)
            adapter.generate.side_effect = None
            adapter.generate.return_value = "Answer"
            self.assertEqual(usage.generate("bob", adapter, request, per_minute=1, max_active=1), "Answer")
        with patch("app.managed_ai.monotonic", return_value=70):
            self.assertEqual(usage.generate("alice", adapter, request, per_minute=1, max_active=1), "Answer")
