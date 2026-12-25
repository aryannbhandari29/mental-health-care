"""Security, privacy, and hardening tests for Milestone 10."""

from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import create_app  # noqa: E402
from app.config import TestingConfig  # noqa: E402


class SecurityHardeningTestCase(unittest.TestCase):
    """Verifies HTTP headers, CORS, rate limits, payload caps, and consent sweep."""

    def setUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        self.db_path = Path(self._tmpdir.name) / "test_security.db"

        class LocalSecurityConfig(TestingConfig):
            DATABASE_PATH = str(self.db_path)
            RATE_LIMIT_ENABLED = True
            CHAT_RATE_LIMIT_REQUESTS = 2
            CHAT_RATE_LIMIT_WINDOW_SECONDS = 60
            PREDICT_RATE_LIMIT_REQUESTS = 2
            PREDICT_RATE_LIMIT_WINDOW_SECONDS = 60
            GEMINI_API_KEY = "super-secret-audit-key"

        self.app = create_app(LocalSecurityConfig)
        self.client = self.app.test_client()

    def tearDown(self) -> None:
        self._tmpdir.cleanup()

    def test_baseline_security_headers_and_no_store_on_api(self) -> None:
        resp = self.client.get("/api/health")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.headers.get("X-Content-Type-Options"), "nosniff")
        self.assertEqual(resp.headers.get("X-Frame-Options"), "DENY")
        self.assertEqual(resp.headers.get("Referrer-Policy"), "no-referrer")
        self.assertIn("camera=()", resp.headers.get("Permissions-Policy", ""))
        self.assertIn("default-src 'none'", resp.headers.get("Content-Security-Policy", ""))
        self.assertIn("no-store", resp.headers.get("Cache-Control", ""))
        self.assertEqual(resp.headers.get("Pragma"), "no-cache")

    def test_cors_allows_configured_origin_and_denies_others(self) -> None:
        allowed = self.client.get(
            "/api/health",
            headers={"Origin": "http://localhost:5173"},
        )
        self.assertEqual(
            allowed.headers.get("Access-Control-Allow-Origin"),
            "http://localhost:5173",
        )
        self.assertIsNone(allowed.headers.get("Access-Control-Allow-Credentials"))

        denied = self.client.get(
            "/api/health",
            headers={"Origin": "https://untrusted.example.org"},
        )
        self.assertIsNone(denied.headers.get("Access-Control-Allow-Origin"))

    def test_wildcard_cors_origin_rejected_at_startup(self) -> None:
        class WildcardConfig(TestingConfig):
            CORS_ORIGINS = ["*"]

        with self.assertRaises(ValueError):
            create_app(WildcardConfig)

    def test_rate_limiting_enforced_on_chat_and_predict(self) -> None:
        # Chat rate limit = 2 per 60s
        for _ in range(2):
            r = self.client.post("/api/chat", json={"message": ""})
            self.assertEqual(r.status_code, 400)
        blocked_chat = self.client.post("/api/chat", json={"message": "hello"})
        self.assertEqual(blocked_chat.status_code, 429)
        self.assertIn("Retry-After", blocked_chat.headers)
        self.assertIn("findahelpline.com", blocked_chat.get_json()["message"])

        # Predict rate limit = 2 per 60s
        for _ in range(2):
            r = self.client.post("/api/predict", json={})
            self.assertEqual(r.status_code, 400)
        blocked_pred = self.client.post("/api/predict", json={})
        self.assertEqual(blocked_pred.status_code, 429)
        self.assertIn("Retry-After", blocked_pred.headers)

    def test_oversized_payload_rejected_with_413(self) -> None:
        huge = "x" * (1024 * 1024 + 100)
        resp = self.client.post(
            "/api/journal",
            data=huge,
            content_type="application/json",
        )
        self.assertEqual(resp.status_code, 413)
        self.assertTrue(resp.is_json)

    def test_secrets_never_exposed_in_status_or_health_endpoints(self) -> None:
        for path in ("/api/health", "/api/chat/status", "/api/wellness/summary"):
            with self.subTest(path=path):
                resp = self.client.get(path)
                self.assertEqual(resp.status_code, 200)
                self.assertNotIn("super-secret-audit-key", resp.get_data(as_text=True))

    def test_consent_enforced_across_all_storage_endpoints(self) -> None:
        write_endpoints = [
            ("POST", "/api/assessments", {"assessment_data": {"a": 1}}),
            ("POST", "/api/screenings", {"screening_type": "gad7", "answers": [0] * 7}),
            ("POST", "/api/moods", {"mood_score": 5, "emotions": ["calm"]}),
            ("POST", "/api/journal", {"title": "T", "content": "C", "emotions": []}),
            (
                "POST",
                "/api/breathing",
                {"exercise_type": "box", "duration_seconds": 60, "cycles_completed": 4},
            ),
        ]

        for method, path, base_body in write_endpoints:
            with self.subTest(path=path, case="missing_consent"):
                resp = self.client.open(path, method=method, json=base_body)
                self.assertEqual(resp.status_code, 400)

            with self.subTest(path=path, case="false_consent"):
                resp = self.client.open(
                    path,
                    method=method,
                    json={**base_body, "consent": False},
                )
                self.assertEqual(resp.status_code, 403)

    def test_unhandled_exception_does_not_leak_details(self) -> None:
        self.app.config["PROPAGATE_EXCEPTIONS"] = False

        @self.app.get("/api/test-crash")
        def crash():
            raise RuntimeError("secret-internal-token")

        resp = self.client.get("/api/test-crash")
        self.assertEqual(resp.status_code, 500)
        body = resp.get_data(as_text=True)
        self.assertNotIn("secret-internal-token", body)
        self.assertEqual(resp.get_json()["error"], "Internal Server Error")


if __name__ == "__main__":
    unittest.main()
