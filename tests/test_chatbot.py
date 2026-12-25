"""Automated tests for Milestone 7 (Gemini AI mental wellness chatbot)."""

from __future__ import annotations

import sqlite3
import sys
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock

BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import create_app  # noqa: E402
from app.config import TestingConfig  # noqa: E402
from app.services.chatbot_service import ChatbotService  # noqa: E402


class _FakeRateLimitError(Exception):
    def __init__(self) -> None:
        super().__init__("rate limit exceeded")
        self.code = 429
        self.status = "RESOURCE_EXHAUSTED"


class ChatbotApiTestCase(unittest.TestCase):
    """Tests covering Gemini mocking, context, validation, errors, privacy, and safety."""

    def setUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        self.db_path = Path(self._tmpdir.name) / "test_chatbot.db"

        class LocalTestConfig(TestingConfig):
            DATABASE_PATH = str(self.db_path)
            GEMINI_API_KEY = "test-fake-key-never-real"
            GEMINI_MODEL = "gemini-3.5-flash-lite"

        self.app = create_app(LocalTestConfig)
        self.client = self.app.test_client()

    def tearDown(self) -> None:
        self._tmpdir.cleanup()

    def _attach_mock_service(self, client_factory, *, api_key="test-fake-key-never-real"):
        service = ChatbotService(
            api_key=api_key,
            model="gemini-3.5-flash-lite",
            timeout_seconds=10.0,
            client_factory=client_factory,
        )
        self.app.extensions["chatbot_service"] = service
        return service

    def _table_row_counts(self) -> tuple[int, int]:
        with closing(sqlite3.connect(str(self.db_path))) as conn:
            a_count = conn.execute("SELECT COUNT(*) FROM assessments;").fetchone()[0]
            s_count = conn.execute("SELECT COUNT(*) FROM screenings;").fetchone()[0]
        return a_count, s_count

    def test_status_endpoint_never_exposes_api_key(self) -> None:
        resp = self.client.get("/api/chat/status")
        self.assertEqual(resp.status_code, 200)
        body = resp.get_json()
        self.assertTrue(body["configured"])
        self.assertEqual(body["model"], "gemini-3.5-flash-lite")
        self.assertNotIn("test-fake-key-never-real", resp.get_data(as_text=True))

    def test_successful_conversation_and_context_forwarding(self) -> None:
        fake_client = MagicMock()
        fake_client.models.generate_content.return_value = SimpleNamespace(
            text="That sounds exhausting. Would you like to try a 4-4-4-4 box breathing exercise together?"
        )
        captured = {}

        def factory(api_key: str, timeout: float):
            captured["api_key"] = api_key
            captured["timeout"] = timeout
            return fake_client

        self._attach_mock_service(factory)

        resp = self.client.post(
            "/api/chat",
            json={
                "message": "Yes, how do I do that?",
                "history": [
                    {"role": "user", "content": "I feel stressed after a long day."},
                    {"role": "assistant", "content": "I hear you. Want a quick grounding tool?"},
                ],
                "location": "india",
            },
        )
        self.assertEqual(resp.status_code, 200)
        body = resp.get_json()
        self.assertIn("breathing exercise", body["reply"])
        self.assertEqual(body["model"], "gemini-3.5-flash-lite")
        self.assertEqual(body["source"], "gemini")
        self.assertTrue(body["ai_generated"])
        self.assertFalse(body["safety_flagged"])
        self.assertFalse(body["persisted"])

        # Verify Gemini received full contextual conversation with system instruction
        self.assertEqual(captured["api_key"], "test-fake-key-never-real")
        call_kwargs = fake_client.models.generate_content.call_args.kwargs
        self.assertEqual(call_kwargs["model"], "gemini-3.5-flash-lite")
        contents = call_kwargs["contents"]
        self.assertEqual(len(contents), 3)
        self.assertEqual(contents[0].role, "user")
        self.assertEqual(contents[1].role, "model")
        self.assertEqual(contents[2].role, "user")
        self.assertIn("Never claim to be a therapist", call_kwargs["config"].system_instruction.replace("NEVER", "Never"))

        # Privacy check: chat must NOT persist to SQLite
        self.assertEqual(self._table_row_counts(), (0, 0))

    def test_missing_api_key_returns_503_for_normal_messages(self) -> None:
        self._attach_mock_service(MagicMock(), api_key=None)
        status_resp = self.client.get("/api/chat/status")
        self.assertFalse(status_resp.get_json()["configured"])

        resp = self.client.post("/api/chat", json={"message": "I feel stressed today."})
        self.assertEqual(resp.status_code, 503)
        self.assertEqual(resp.get_json()["error"], "Service Unavailable")
        self.assertIn("GEMINI_API_KEY", resp.get_json()["message"])

    def test_safety_response_prioritized_even_without_api_key(self) -> None:
        mock_factory = MagicMock()
        self._attach_mock_service(mock_factory, api_key=None)

        crisis_messages = [
            "Sometimes I think I want to die.",
            "I've had thoughts of hurting myself tonight.",
            "I am feeling suicidal right now.",
        ]
        for text in crisis_messages:
            with self.subTest(message=text):
                resp = self.client.post(
                    "/api/chat",
                    json={"message": text, "location": "india"},
                )
                self.assertEqual(resp.status_code, 200)
                body = resp.get_json()
                self.assertTrue(body["safety_flagged"])
                self.assertEqual(body["source"], "safety_guard")
                self.assertFalse(body["ai_generated"])
                self.assertFalse(body["persisted"])
                self.assertIn("14416", body["reply"])
                self.assertIn("not", body["reply"].lower())
                self.assertIn("emergency", body["reply"].lower())
                self.assertIn("India", body["safety_resources"][0]["region"])

        # Gemini must NOT be called when self-harm risk is detected
        mock_factory.assert_not_called()

    def test_validation_rejects_invalid_messages_history_and_assessment_fields(self) -> None:
        mock_factory = MagicMock()
        self._attach_mock_service(mock_factory)

        bad_cases = [
            ("empty object", {}),
            ("blank message", {"message": "   "}),
            ("non-string message", {"message": 123}),
            ("too long message", {"message": "a" * 2001}),
            ("history not list", {"message": "hi", "history": "nope"}),
            ("too many history items", {"message": "hi", "history": [{"role": "user", "content": "x"}] * 21}),
            ("invalid history role", {"message": "hi", "history": [{"role": "system", "content": "x"}]}),
            ("empty history content", {"message": "hi", "history": [{"role": "user", "content": " "}]}),
            ("phq9 record rejected", {"message": "hi", "phq9_answers": [0] * 9}),
            ("assessment record rejected", {"message": "hi", "assessment_data": {"Age": 25}}),
            ("api key in body rejected", {"message": "hi", "api_key": "abc"}),
            ("non-string location", {"message": "hi", "location": 99}),
        ]
        for label, payload in bad_cases:
            with self.subTest(case=label):
                resp = self.client.post("/api/chat", json=payload)
                self.assertEqual(resp.status_code, 400)

        raw_bad = self.client.post(
            "/api/chat",
            data="{not json",
            content_type="application/json",
        )
        self.assertEqual(raw_bad.status_code, 400)
        mock_factory.assert_not_called()

    def test_handles_rate_limit_timeout_and_upstream_errors_gracefully(self) -> None:
        # 429 rate limit
        rl_client = MagicMock()
        rl_client.models.generate_content.side_effect = _FakeRateLimitError()
        self._attach_mock_service(lambda *_: rl_client)
        r429 = self.client.post("/api/chat", json={"message": "Help me relax."})
        self.assertEqual(r429.status_code, 429)
        self.assertEqual(r429.get_json()["error"], "Too Many Requests")

        # 504 timeout
        to_client = MagicMock()
        to_client.models.generate_content.side_effect = TimeoutError("socket timed out")
        self._attach_mock_service(lambda *_: to_client)
        r504 = self.client.post("/api/chat", json={"message": "Help me relax."})
        self.assertEqual(r504.status_code, 504)
        self.assertEqual(r504.get_json()["error"], "Gateway Timeout")

        # 502 generic upstream failure (does not leak API key or secret exception details)
        err_client = MagicMock()
        err_client.models.generate_content.side_effect = RuntimeError("internal secret test-fake-key-never-real")
        self._attach_mock_service(lambda *_: err_client)
        r502 = self.client.post("/api/chat", json={"message": "Help me relax."})
        self.assertEqual(r502.status_code, 502)
        self.assertNotIn("test-fake-key-never-real", r502.get_data(as_text=True))
        self.assertNotIn("internal secret", r502.get_data(as_text=True))

        # 502 empty Gemini response
        empty_client = MagicMock()
        empty_client.models.generate_content.return_value = SimpleNamespace(text="   ")
        self._attach_mock_service(lambda *_: empty_client)
        r_empty = self.client.post("/api/chat", json={"message": "Help me relax."})
        self.assertEqual(r_empty.status_code, 502)


if __name__ == "__main__":
    unittest.main()
