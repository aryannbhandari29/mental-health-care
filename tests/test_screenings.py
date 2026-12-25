"""Automated tests for Milestone 6 (PHQ-9 and GAD-7 screening assessments)."""

from __future__ import annotations

import sqlite3
import sys
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import create_app  # noqa: E402
from app.config import TestingConfig  # noqa: E402


class ScreeningApiTestCase(unittest.TestCase):
    """Tests covering scoring boundaries, safety flow, validation, consent, and deletion."""

    def setUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        self.db_path = Path(self._tmpdir.name) / "test_screenings.db"

        class LocalTestConfig(TestingConfig):
            DATABASE_PATH = str(self.db_path)

        self.app = create_app(LocalTestConfig)
        self.client = self.app.test_client()

    def tearDown(self) -> None:
        self._tmpdir.cleanup()

    def _screening_count(self) -> int:
        with closing(sqlite3.connect(str(self.db_path))) as conn:
            return conn.execute("SELECT COUNT(*) FROM screenings;").fetchone()[0]

    def _make_phq9(self, target_total: int, q9: int = 0) -> list[int]:
        """Build a valid 9-item PHQ-9 answer array summing to target_total."""
        answers = [0] * 9
        answers[8] = q9
        remaining = target_total - q9
        for i in range(8):
            take = min(3, remaining)
            answers[i] = take
            remaining -= take
        self.assertEqual(remaining, 0)
        return answers

    def _make_gad7(self, target_total: int) -> list[int]:
        """Build a valid 7-item GAD-7 answer array summing to target_total."""
        answers = [0] * 7
        remaining = target_total
        for i in range(7):
            take = min(3, remaining)
            answers[i] = take
            remaining -= take
        self.assertEqual(remaining, 0)
        return answers

    def test_screenings_table_initialized_alongside_assessments(self) -> None:
        with closing(sqlite3.connect(str(self.db_path))) as conn:
            tables = {
                row[0]
                for row in conn.execute(
                    "SELECT name FROM sqlite_master WHERE type='table';"
                ).fetchall()
            }
            cols = [
                row[1]
                for row in conn.execute("PRAGMA table_info(screenings);").fetchall()
            ]
        self.assertIn("assessments", tables)
        self.assertIn("screenings", tables)
        self.assertEqual(
            cols,
            [
                "id",
                "student_id",
                "created_at",
                "screening_type",
                "answers",
                "total_score",
                "max_score",
                "severity",
                "safety_flagged",
            ],
        )

    def test_questions_endpoints_return_exact_validated_counts(self) -> None:
        phq9 = self.client.get("/api/screenings/questions/phq9")
        self.assertEqual(phq9.status_code, 200)
        phq9_body = phq9.get_json()
        self.assertEqual(len(phq9_body["questions"]), 9)
        self.assertEqual(phq9_body["max_score"], 27)
        self.assertIn("last 2 weeks", phq9_body["timeframe"].lower())
        self.assertEqual(
            [opt["label"] for opt in phq9_body["response_options"]],
            ["Not at all", "Several days", "More than half the days", "Nearly every day"],
        )

        gad7 = self.client.get("/api/screenings/questions/gad7")
        self.assertEqual(gad7.status_code, 200)
        gad7_body = gad7.get_json()
        self.assertEqual(len(gad7_body["questions"]), 7)
        self.assertEqual(gad7_body["max_score"], 21)

        unknown = self.client.get("/api/screenings/questions/unknown")
        self.assertEqual(unknown.status_code, 404)

    def test_phq9_all_severity_boundaries(self) -> None:
        boundaries = [
            (0, "Minimal depression"),
            (4, "Minimal depression"),
            (5, "Mild depression"),
            (9, "Mild depression"),
            (10, "Moderate depression"),
            (14, "Moderate depression"),
            (15, "Moderately severe depression"),
            (19, "Moderately severe depression"),
            (20, "Severe depression"),
            (27, "Severe depression"),
        ]
        for score, expected_severity in boundaries:
            with self.subTest(score=score):
                q9 = 3 if score >= 25 else 0
                answers = self._make_phq9(score, q9=q9)
                resp = self.client.post(
                    "/api/screenings/phq9/score",
                    json={"answers": answers},
                )
                self.assertEqual(resp.status_code, 200)
                body = resp.get_json()
                self.assertEqual(body["total_score"], score)
                self.assertEqual(body["max_score"], 27)
                self.assertEqual(body["severity"], expected_severity)
                self.assertFalse(body["persisted"])
                self.assertEqual(body["safety_flagged"], q9 > 0)
        self.assertEqual(self._screening_count(), 0)

    def test_gad7_all_severity_boundaries(self) -> None:
        boundaries = [
            (0, "Minimal anxiety"),
            (4, "Minimal anxiety"),
            (5, "Mild anxiety"),
            (9, "Mild anxiety"),
            (10, "Moderate anxiety"),
            (14, "Moderate anxiety"),
            (15, "Severe anxiety"),
            (21, "Severe anxiety"),
        ]
        for score, expected_severity in boundaries:
            with self.subTest(score=score):
                answers = self._make_gad7(score)
                resp = self.client.post(
                    "/api/screenings/gad7/score",
                    json={"answers": answers},
                )
                self.assertEqual(resp.status_code, 200)
                body = resp.get_json()
                self.assertEqual(body["total_score"], score)
                self.assertEqual(body["max_score"], 21)
                self.assertEqual(body["severity"], expected_severity)
                self.assertFalse(body["persisted"])
                self.assertFalse(body["safety_flagged"])
        self.assertEqual(self._screening_count(), 0)

    def test_phq9_question_9_triggers_safety_regardless_of_total_score(self) -> None:
        # Even with Minimal total score (1), Q9 > 0 must trigger urgent safety support.
        for q9_val in (1, 2, 3):
            with self.subTest(q9=q9_val):
                answers = [0] * 8 + [q9_val]
                resp = self.client.post(
                    "/api/screenings/phq9/score",
                    json={"answers": answers},
                )
                self.assertEqual(resp.status_code, 200)
                body = resp.get_json()
                self.assertEqual(body["total_score"], q9_val)
                self.assertEqual(body["severity"], "Minimal depression")
                self.assertTrue(body["safety_flagged"])
                self.assertIsNotNone(body["safety_message"])
                self.assertIn("automated score alone", body["safety_message"].lower())
                self.assertGreaterEqual(len(body["safety_resources"]), 3)
        self.assertEqual(self._screening_count(), 0)

        # Q9 == 0 must not set safety_flagged.
        safe_resp = self.client.post(
            "/api/screenings/phq9/score",
            json={"answers": [3, 3, 3, 3, 3, 3, 3, 3, 0]},
        )
        self.assertEqual(safe_resp.status_code, 200)
        self.assertFalse(safe_resp.get_json()["safety_flagged"])

    def test_invalid_and_missing_screening_responses_rejected(self) -> None:
        bad_cases = [
            ("missing answers", {}),
            ("too few phq9", {"answers": [0] * 8}),
            ("too many phq9", {"answers": [0] * 10}),
            ("value above 3", {"answers": [0, 1, 2, 4, 0, 0, 0, 0, 0]}),
            ("negative value", {"answers": [-1, 0, 0, 0, 0, 0, 0, 0, 0]}),
            ("boolean answer", {"answers": [True, 0, 0, 0, 0, 0, 0, 0, 0]}),
            ("string answer", {"answers": ["1", 0, 0, 0, 0, 0, 0, 0, 0]}),
            ("null answer", {"answers": [None, 0, 0, 0, 0, 0, 0, 0, 0]}),
            ("client tries to spoof score", {"answers": [0] * 9, "total_score": 25}),
            ("unexpected PII", {"answers": [0] * 9, "email": "a@b.com"}),
        ]
        for label, payload in bad_cases:
            with self.subTest(case=label):
                resp = self.client.post("/api/screenings/phq9/score", json=payload)
                self.assertEqual(resp.status_code, 400)

        bad_gad7 = self.client.post(
            "/api/screenings/gad7/score",
            json={"answers": [0] * 9},
        )
        self.assertEqual(bad_gad7.status_code, 400)

        raw_bad = self.client.post(
            "/api/screenings/phq9/score",
            data="{not json",
            content_type="application/json",
        )
        self.assertEqual(raw_bad.status_code, 400)

    def test_consent_required_for_saving_screening(self) -> None:
        # consent: false -> 403
        denied = self.client.post(
            "/api/screenings",
            json={"consent": False, "screening_type": "phq9", "answers": [1] * 9},
        )
        self.assertEqual(denied.status_code, 403)
        self.assertEqual(self._screening_count(), 0)

        # missing/invalid consent -> 400
        for bad_payload in (
            {"screening_type": "gad7", "answers": [0] * 7},
            {"consent": "true", "screening_type": "gad7", "answers": [0] * 7},
            {"consent": 1, "screening_type": "gad7", "answers": [0] * 7},
        ):
            with self.subTest(payload=bad_payload):
                resp = self.client.post("/api/screenings", json=bad_payload)
                self.assertEqual(resp.status_code, 400)
                self.assertEqual(self._screening_count(), 0)

        # Client-supplied score on save rejected
        spoof = self.client.post(
            "/api/screenings",
            json={
                "consent": True,
                "screening_type": "phq9",
                "answers": [0] * 9,
                "total_score": 27,
            },
        )
        self.assertEqual(spoof.status_code, 400)
        self.assertEqual(self._screening_count(), 0)

    def test_save_filter_retrieve_and_delete_screenings(self) -> None:
        phq9_save = self.client.post(
            "/api/screenings",
            json={
                "consent": True,
                "screening_type": "phq9",
                "answers": [0, 0, 0, 0, 0, 0, 0, 0, 1],
            },
        )
        self.assertEqual(phq9_save.status_code, 201)
        phq9_rec = phq9_save.get_json()
        self.assertEqual(phq9_rec["total_score"], 1)
        self.assertEqual(phq9_rec["severity"], "Minimal depression")
        self.assertTrue(phq9_rec["safety_flagged"])
        self.assertGreaterEqual(len(phq9_rec["safety_resources"]), 3)

        gad7_save = self.client.post(
            "/api/screenings",
            json={
                "consent": True,
                "screening_type": "gad7",
                "answers": [2, 2, 2, 1, 1, 1, 1],
            },
        )
        self.assertEqual(gad7_save.status_code, 201)
        gad7_rec = gad7_save.get_json()
        self.assertEqual(gad7_rec["total_score"], 10)
        self.assertEqual(gad7_rec["severity"], "Moderate anxiety")
        self.assertFalse(gad7_rec["safety_flagged"])

        # List all (newest first)
        all_resp = self.client.get("/api/screenings")
        self.assertEqual(all_resp.status_code, 200)
        all_body = all_resp.get_json()
        self.assertEqual(all_body["count"], 2)
        self.assertEqual(all_body["screenings"][0]["id"], gad7_rec["id"])

        # Filter by type
        phq9_only = self.client.get("/api/screenings?type=phq9")
        self.assertEqual(phq9_only.status_code, 200)
        self.assertEqual(phq9_only.get_json()["count"], 1)
        self.assertEqual(phq9_only.get_json()["screenings"][0]["id"], phq9_rec["id"])

        bad_filter = self.client.get("/api/screenings?type=invalid")
        self.assertEqual(bad_filter.status_code, 400)

        # Delete individual record
        del_resp = self.client.delete(f"/api/screenings/{phq9_rec['id']}")
        self.assertEqual(del_resp.status_code, 200)
        self.assertEqual(del_resp.get_json(), {"deleted": True, "id": phq9_rec["id"]})
        self.assertEqual(self._screening_count(), 1)

        # Deleting missing ID returns 404
        missing_resp = self.client.delete(f"/api/screenings/{phq9_rec['id']}")
        self.assertEqual(missing_resp.status_code, 404)

    def test_database_error_does_not_leak_internals(self) -> None:
        with patch(
            "app.services.screening_service.insert_screening",
            side_effect=sqlite3.OperationalError("sensitive sqlite internals"),
        ):
            resp = self.client.post(
                "/api/screenings",
                json={"consent": True, "screening_type": "gad7", "answers": [0] * 7},
            )
        self.assertEqual(resp.status_code, 500)
        self.assertNotIn("sensitive sqlite internals", resp.get_data(as_text=True))
        self.assertEqual(resp.get_json()["message"], "A database error occurred.")


if __name__ == "__main__":
    unittest.main()
