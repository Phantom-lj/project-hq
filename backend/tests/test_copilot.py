import json
import unittest
from unittest.mock import patch

import httpx

from app.copilot import generate_answer


class CopilotProviderTest(unittest.TestCase):
    def test_priority_prompt_sends_recorded_dependencies_instead_of_project_next_action(self):
        context = {
            "project": {
                "name": "Tool library",
                "description": "Prepare the opening day.",
                "next_action": "Work with the volunteers",
            },
            "task_counts": {"total": 2, "open": 2, "blocked": 1},
            "tasks": [
                {
                    "title": "Confirm storage room access", "description": "", "status": "Blocked",
                    "priority": "P0", "due_date": "", "prerequisites": [],
                },
                {
                    "title": "Publish opening-day hours", "description": "", "status": "Todo",
                    "priority": "P1", "due_date": "", "prerequisites": [
                        {"title": "Confirm storage room access", "status": "Blocked"},
                    ],
                },
            ],
        }

        def respond(request: httpx.Request) -> httpx.Response:
            self.assertEqual(request.method, "POST")
            self.assertEqual(str(request.url), "http://ollama:11434/api/chat")
            payload = json.loads(request.content)
            self.assertNotIn("tools", payload)
            context_json = payload["messages"][1]["content"].split("\nProject data:\n", 1)[1]
            sent = json.loads(context_json)
            self.assertEqual(sent["project"], {"name": "Tool library", "description": "Prepare the opening day."})
            self.assertEqual(sent["tasks"][0]["prerequisites"], [])
            self.assertEqual(sent["tasks"][1]["prerequisites"], [
                {"title": "Confirm storage room access", "status": "Blocked"},
            ])
            return httpx.Response(200, json={"message": {"content": "Confirm storage room access first."}})

        client = httpx.Client(transport=httpx.MockTransport(respond))
        with patch("app.copilot.httpx.Client", return_value=client):
            self.assertEqual(generate_answer("local-model", "priorities", context), "Confirm storage room access first.")
