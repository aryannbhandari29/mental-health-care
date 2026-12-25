"""Automated tests for Personalized AI Context Engine, consent gating, and student isolation.

Covers:
    1. PHQ-9 latest result, item responses, severity, and previous trends injected into Gemini.
    2. GAD-7 latest result, item responses, severity, and previous trends injected into Gemini.
    3. Workplace survey (OSMI 2014 pattern) injected strictly as historical non-diagnostic context.
    4. Mood tracker recent entries, scores, emotions, notes, and trend injected.
    5. Private journal entries strictly EXCLUDED without explicit opt-in consent.
    6. Newly completed assessments are immediately reflected in subsequent AI calls.
    7. Strict cross-user isolation (Student A cannot read, delete, or inject Student B's data).
    8. Missing assessment results are marked explicitly unavailable rather than fabricated.
    9. Gentle context-aware PHQ-9 / GAD-7 recommendations (suppressed when recently completed).
    10. Older assessments (>14 days) flagged as reflecting an earlier period.
    11. Conversation history continuity forwarded cleanly.
    12. Existing Gemini safety guard takes priority over DB context and Gemini API calls.
    13. AUTH_REQUIRED mode enforces valid Bearer tokens across endpoints.
    14. Delete-all endpoint removes only the calling student's records and revokes journal consent.
    15. Legacy single-user database schema auto-migrates safely by adding student_id.
"""

from __future__ import annotations

import sqlite3
import tempfile
import unittest
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace

import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from app import create_app
from app.config import TestingConfig
from app.services.chatbot_service import ChatbotService


class _CapturingGeminiClient:
    """Mock Google Gen AI client that captures the exact system_instruction & contents."""

    def __init__(self, reply_text: str = "I hear you and I'm here with you.") -> None:
        self.reply_text = reply_text
        self.calls: list[dict] = []
        self.models = self

    def generate_content(self, *, model, contents, config):
        self.calls.append(
            {
                "model": model,
                "contents": contents,
                "system_instruction": getattr(config, "system_instruction", ""),
            }
        )
        return SimpleNamespace(text=self.reply_text)


class PersonalizedAiContextTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp_dir.name) / "ai_context_test.db"

        class TestCfg(TestingConfig):
            DATABASE_PATH = str(self.db_path)
            GEMINI_API_KEY = "mock-test-key"

        self.app = create_app(TestCfg)
        self.mock_client = _CapturingGeminiClient()
        self.app.extensions["chatbot_service"] = ChatbotService(
            api_key="mock-test-key",
            model="gemini-3.5-flash-lite",
            client_factory=lambda _key, _timeout: self.mock_client,
        )
        self.client = self.app.test_client()

    def tearDown(self) -> None:
        self.tmp_dir.cleanup()

    def _register_and_headers(self, email: str, name: str) -> tuple[str, dict[str, str]]:
        resp = self.client.post(
            "/api/auth/register",
            json={
                "email": email,
                "display_name": name,
                "password": "StrongPassword123!",
            },
        )
        self.assertEqual(resp.status_code, 201)
        body = resp.get_json()
        return body["student"]["id"], {"Authorization": f"Bearer {body['token']}"}

    def test_full_context_injection_and_journal_consent_gate(self) -> None:
        _, headers = self._register_and_headers("alice@example.edu", "Alice")

        # Save PHQ-9 (score 16, elevated Q7 concentration)
        phq_resp = self.client.post(
            "/api/screenings",
            headers=headers,
            json={
                "consent": True,
                "screening_type": "phq9",
                "answers": [2, 2, 2, 2, 2, 2, 3, 1, 0],
            },
        )
        self.assertEqual(phq_resp.status_code, 201)

        # Save GAD-7 (score 13)
        gad_resp = self.client.post(
            "/api/screenings",
            headers=headers,
            json={
                "consent": True,
                "screening_type": "gad7",
                "answers": [2, 2, 2, 2, 2, 2, 1],
            },
        )
        self.assertEqual(gad_resp.status_code, 201)

        # Save workplace survey
        ws_resp = self.client.post(
            "/api/assessments",
            headers=headers,
            json={
                "consent": True,
                "assessment_data": {"work_interfere": "Often", "benefits": "Yes"},
                "predicted_category": "Yes",
                "estimated_probabilities": {"Yes": 0.78, "No": 0.22},
                "model_version": "osmi-rf-1.0.0",
            },
        )
        self.assertEqual(ws_resp.status_code, 201)

        # Save mood entry
        mood_resp = self.client.post(
            "/api/moods",
            headers=headers,
            json={
                "consent": True,
                "mood_score": 3,
                "emotions": ["tired", "overwhelmed"],
                "note": "Hard time staying focused before exams.",
            },
        )
        self.assertEqual(mood_resp.status_code, 201)

        # Save private journal entry (MUST be excluded without explicit consent)
        secret_journal_phrase = "UNIQUE_PRIVATE_DIARY_SECRET_991"
        j_resp = self.client.post(
            "/api/journal",
            headers=headers,
            json={
                "consent": True,
                "title": "Late night note",
                "content": secret_journal_phrase,
                "emotions": ["anxious"],
            },
        )
        self.assertEqual(j_resp.status_code, 201)

        # Chat turn 1: journal consent is OFF by default
        chat1 = self.client.post(
            "/api/chat",
            headers=headers,
            json={
                "message": "Why am I unable to concentrate on my studies?",
                "history": [{"role": "user", "content": "Hi, I need study focus help."}],
            },
        )
        self.assertEqual(chat1.status_code, 200)
        body1 = chat1.get_json()
        self.assertIn("phq9", body1["context_used"])
        self.assertIn("gad7", body1["context_used"])
        self.assertIn("workplace", body1["context_used"])
        self.assertIn("moods", body1["context_used"])
        self.assertNotIn("journal", body1["context_used"])

        sys_prompt_1 = self.mock_client.calls[-1]["system_instruction"]
        self.assertIn("16/27", sys_prompt_1)
        self.assertIn("Trouble concentrating", sys_prompt_1)
        self.assertIn("13/21", sys_prompt_1)
        self.assertIn("OSMI 2014", sys_prompt_1)
        self.assertIn("NOT a diagnosis", sys_prompt_1)
        self.assertIn("Hard time staying focused before exams.", sys_prompt_1)
        self.assertNotIn(secret_journal_phrase, sys_prompt_1)
        # History turn forwarded cleanly
        self.assertEqual(len(self.mock_client.calls[-1]["contents"]), 2)

        # Trying to turn on journal sharing WITHOUT explicit journal_consent fails (403)
        denied = self.client.put(
            "/api/ai-privacy",
            headers=headers,
            json={"share_journal": True},
        )
        self.assertEqual(denied.status_code, 403)

        # Grant explicit journal consent -> journal now included on next chat turn
        granted = self.client.put(
            "/api/ai-privacy",
            headers=headers,
            json={"share_journal": True, "journal_consent": True},
        )
        self.assertEqual(granted.status_code, 200)
        self.assertTrue(granted.get_json()["preferences"]["share_journal"])

        chat2 = self.client.post(
            "/api/chat",
            headers=headers,
            json={"message": "Can we reflect on what I wrote recently?"},
        )
        self.assertEqual(chat2.status_code, 200)
        self.assertIn("journal", chat2.get_json()["context_used"])
        sys_prompt_2 = self.mock_client.calls[-1]["system_instruction"]
        self.assertIn(secret_journal_phrase, sys_prompt_2)

    def test_cross_user_isolation_and_delete_all(self) -> None:
        _, alice_headers = self._register_and_headers("alice2@example.edu", "Alice")
        _, bob_headers = self._register_and_headers("bob2@example.edu", "Bob")

        # Alice saves sensitive PHQ-9 (score 18) and journal entry
        s_resp = self.client.post(
            "/api/screenings",
            headers=alice_headers,
            json={
                "consent": True,
                "screening_type": "phq9",
                "answers": [2] * 9,
            },
        )
        alice_screening_id = s_resp.get_json()["id"]

        self.client.post(
            "/api/journal",
            headers=alice_headers,
            json={
                "consent": True,
                "title": "Alice secret",
                "content": "ALICE_ONLY_JOURNAL_MARKER",
                "emotions": ["sad"],
            },
        )
        self.client.put(
            "/api/ai-privacy",
            headers=alice_headers,
            json={"share_journal": True, "journal_consent": True},
        )

        # Bob lists screenings -> sees 0; tries to delete Alice's screening -> 404
        bob_list = self.client.get("/api/screenings", headers=bob_headers)
        self.assertEqual(bob_list.get_json()["count"], 0)
        bob_del = self.client.delete(
            f"/api/screenings/{alice_screening_id}", headers=bob_headers
        )
        self.assertEqual(bob_del.status_code, 404)

        # Bob chats -> Alice's PHQ-9 and journal MUST NOT appear
        bob_chat = self.client.post(
            "/api/chat",
            headers=bob_headers,
            json={"message": "How am I doing lately?"},
        )
        self.assertEqual(bob_chat.status_code, 200)
        self.assertEqual(bob_chat.get_json()["context_used"], [])
        bob_prompt = self.mock_client.calls[-1]["system_instruction"]
        self.assertNotIn("18/27", bob_prompt)
        self.assertNotIn("ALICE_ONLY_JOURNAL_MARKER", bob_prompt)
        self.assertIn("PHQ-9: Unavailable", bob_prompt)

        # Bob deletes all his data -> Alice's records remain untouched
        self.client.delete("/api/my-data", headers=bob_headers)
        alice_list = self.client.get("/api/screenings", headers=alice_headers)
        self.assertEqual(alice_list.get_json()["count"], 1)

        # Alice deletes all her data -> records gone AND journal consent reset
        self.client.delete("/api/my-data", headers=alice_headers)
        alice_after = self.client.get("/api/screenings", headers=alice_headers)
        self.assertEqual(alice_after.get_json()["count"], 0)
        alice_prefs = self.client.get("/api/ai-privacy", headers=alice_headers)
        self.assertFalse(alice_prefs.get_json()["preferences"]["share_journal"])

    def test_newly_completed_assessment_and_smart_recommendations(self) -> None:
        _, headers = self._register_and_headers("sam@example.edu", "Sam")

        # No PHQ-9/GAD-7 saved yet -> both suggested for persistent depressive + anxious message
        c1 = self.client.post(
            "/api/chat",
            headers=headers,
            json={
                "message": "I have been feeling hopeless with no motivation, and I can't stop worrying all day."
            },
        )
        self.assertEqual(c1.status_code, 200)
        suggested_1 = [r["type"] for r in c1.get_json()["suggested_assessments"]]
        self.assertIn("phq9", suggested_1)
        self.assertIn("gad7", suggested_1)

        # Sam now completes a fresh PHQ-9 (score 10)
        self.client.post(
            "/api/screenings",
            headers=headers,
            json={
                "consent": True,
                "screening_type": "phq9",
                "answers": [2, 2, 1, 2, 1, 1, 1, 0, 0],
            },
        )

        # Next chat turn sees PHQ-9 immediately AND does NOT re-recommend PHQ-9
        c2 = self.client.post(
            "/api/chat",
            headers=headers,
            json={
                "message": "I still feel hopeless and can't stop worrying about exams."
            },
        )
        self.assertEqual(c2.status_code, 200)
        body2 = c2.get_json()
        self.assertIn("phq9", body2["context_used"])
        self.assertIn("10/27", self.mock_client.calls[-1]["system_instruction"])
        suggested_2 = [r["type"] for r in body2["suggested_assessments"]]
        self.assertNotIn("phq9", suggested_2)
        self.assertIn("gad7", suggested_2)

        # Casual everyday stress should NOT spam assessment recommendations
        c3 = self.client.post(
            "/api/chat",
            headers=headers,
            json={"message": "What's a nice afternoon snack while studying?"},
        )
        self.assertEqual(c3.get_json()["suggested_assessments"], [])

    def test_old_assessment_marked_as_older_and_safety_guard_priority(self) -> None:
        student_id, headers = self._register_and_headers("maya@example.edu", "Maya")
        old_date = (datetime.now(timezone.utc) - timedelta(days=45)).isoformat()
        with closing(sqlite3.connect(str(self.db_path))) as conn:
            conn.execute(
                """
                INSERT INTO screenings (
                    student_id, created_at, screening_type, answers,
                    total_score, max_score, severity, safety_flagged
                )
                VALUES (?, ?, 'phq9', '[1,1,1,1,1,1,1,0,0]', 7, 27, 'Mild depression', 0);
                """,
                (student_id, old_date),
            )
            conn.commit()

        chat_old = self.client.post(
            "/api/chat",
            headers=headers,
            json={"message": "I've been feeling hopeless again lately."},
        )
        self.assertEqual(chat_old.status_code, 200)
        prompt = self.mock_client.calls[-1]["system_instruction"]
        self.assertIn("OLDER", prompt)
        # Since PHQ-9 is >14 days old, gently offering it again is allowed
        suggested = [r["type"] for r in chat_old.get_json()["suggested_assessments"]]
        self.assertIn("phq9", suggested)

        # Self-harm message triggers urgent safety guard WITHOUT calling Gemini
        before_calls = len(self.mock_client.calls)
        crisis = self.client.post(
            "/api/chat",
            headers=headers,
            json={"message": "I feel like hurting myself right now.", "location": "india"},
        )
        self.assertEqual(crisis.status_code, 200)
        crisis_body = crisis.get_json()
        self.assertTrue(crisis_body["safety_flagged"])
        self.assertEqual(crisis_body["source"], "safety_guard")
        self.assertEqual(crisis_body["context_used"], [])
        self.assertEqual(len(self.mock_client.calls), before_calls)

    def test_auth_required_mode_rejects_unauthenticated_and_bad_tokens(self) -> None:
        strict_db = Path(self.tmp_dir.name) / "strict.db"

        class StrictCfg(TestingConfig):
            DATABASE_PATH = str(strict_db)
            AUTH_REQUIRED = True

        strict_app = create_app(StrictCfg)
        strict_client = strict_app.test_client()

        self.assertEqual(strict_client.get("/api/screenings").status_code, 401)
        self.assertEqual(
            strict_client.get(
                "/api/ai-privacy", headers={"Authorization": "Bearer invalid-token"}
            ).status_code,
            401,
        )

    def test_legacy_database_migrates_safely_with_student_id(self) -> None:
        legacy_db = Path(self.tmp_dir.name) / "legacy.db"
        with closing(sqlite3.connect(str(legacy_db))) as conn:
            conn.executescript(
                """
                CREATE TABLE assessments (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    created_at TEXT NOT NULL,
                    assessment_data TEXT NOT NULL,
                    predicted_category TEXT NOT NULL,
                    estimated_probabilities TEXT NOT NULL,
                    model_version TEXT NOT NULL
                );
                INSERT INTO assessments (
                    created_at, assessment_data, predicted_category,
                    estimated_probabilities, model_version
                ) VALUES ('2025-01-01T00:00:00+00:00', '{"benefits":"Yes"}', 'Yes', '{"Yes":0.7}', 'osmi-rf-1.0.0');
                """
            )
            conn.commit()

        class LegacyCfg(TestingConfig):
            DATABASE_PATH = str(legacy_db)

        app = create_app(LegacyCfg)
        client = app.test_client()
        resp = client.get("/api/assessments")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.get_json()["count"], 1)


if __name__ == "__main__":
    unittest.main()
