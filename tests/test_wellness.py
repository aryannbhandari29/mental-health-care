"""Automated tests for Milestone 8 (mood tracker, journal, breathing, summary)."""

from __future__ import annotations

import sqlite3
import sys
import tempfile
import unittest
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import create_app  # noqa: E402
from app.config import TestingConfig  # noqa: E402


class WellnessApiTestCase(unittest.TestCase):
    """Tests covering CRUD, consent, validation, trends, search/filter, and summary."""

    def setUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        self.db_path = Path(self._tmpdir.name) / "test_wellness.db"

        class LocalTestConfig(TestingConfig):
            DATABASE_PATH = str(self.db_path)

        self.app = create_app(LocalTestConfig)
        self.client = self.app.test_client()

    def tearDown(self) -> None:
        self._tmpdir.cleanup()

    def _count(self, table: str) -> int:
        with closing(sqlite3.connect(str(self.db_path))) as conn:
            return conn.execute(f"SELECT COUNT(*) FROM {table};").fetchone()[0]

    def test_wellness_tables_initialized_with_existing_tables(self) -> None:
        with closing(sqlite3.connect(str(self.db_path))) as conn:
            tables = {
                row[0]
                for row in conn.execute(
                    "SELECT name FROM sqlite_master WHERE type='table';"
                ).fetchall()
            }
        self.assertTrue(
            {"assessments", "screenings", "mood_entries", "journal_entries", "breathing_sessions"}.issubset(tables)
        )

    def test_mood_crud_ranges_trends_and_stats(self) -> None:
        today = datetime.now(timezone.utc).date()
        d_old = (today - timedelta(days=20)).isoformat()
        d_prev = (today - timedelta(days=4)).isoformat()
        d_now = today.isoformat()

        # Create 3 moods (older month entry + 2 weekly entries showing improving trend)
        r_old = self.client.post(
            "/api/moods",
            json={"consent": True, "entry_date": d_old, "mood_score": 3, "emotions": ["tired"], "note": "Busy week"},
        )
        r1 = self.client.post(
            "/api/moods",
            json={"consent": True, "entry_date": d_prev, "mood_score": 4, "emotions": ["stressed", "anxious"]},
        )
        r2 = self.client.post(
            "/api/moods",
            json={"consent": True, "entry_date": d_now, "mood_score": 8, "emotions": ["calm", "grateful"], "note": "Better sleep"},
        )
        self.assertEqual(r_old.status_code, 201)
        self.assertEqual(r1.status_code, 201)
        self.assertEqual(r2.status_code, 201)

        # Weekly returns 2 entries with improving trend (4 -> 8)
        week = self.client.get("/api/moods?range=week").get_json()
        self.assertEqual(week["count"], 2)
        self.assertEqual(week["stats"]["average"], 6.0)
        self.assertEqual(week["stats"]["min"], 4)
        self.assertEqual(week["stats"]["max"], 8)
        self.assertEqual(week["stats"]["trend"], "improving")

        # Monthly returns all 3
        month = self.client.get("/api/moods?range=month").get_json()
        self.assertEqual(month["count"], 3)

        # Delete entry
        del_id = r1.get_json()["id"]
        self.assertEqual(self.client.delete(f"/api/moods/{del_id}").status_code, 200)
        self.assertEqual(self.client.delete(f"/api/moods/{del_id}").status_code, 404)
        self.assertEqual(self._count("mood_entries"), 2)

    def test_mood_consent_and_validation(self) -> None:
        self.assertEqual(
            self.client.post("/api/moods", json={"consent": False, "mood_score": 5, "emotions": ["calm"]}).status_code,
            403,
        )
        bad_payloads = [
            {"mood_score": 5, "emotions": ["calm"]},
            {"consent": "true", "mood_score": 5, "emotions": ["calm"]},
            {"consent": True, "mood_score": 0, "emotions": ["calm"]},
            {"consent": True, "mood_score": 11, "emotions": ["calm"]},
            {"consent": True, "mood_score": True, "emotions": ["calm"]},
            {"consent": True, "mood_score": 6, "emotions": []},
            {"consent": True, "mood_score": 6, "emotions": ["invalid_mood"]},
            {"consent": True, "mood_score": 6, "emotions": ["calm"], "entry_date": "2026-99-99"},
            {"consent": True, "mood_score": 6, "emotions": ["calm"], "extra": "x"},
        ]
        for payload in bad_payloads:
            with self.subTest(payload=payload):
                self.assertEqual(self.client.post("/api/moods", json=payload).status_code, 400)
        self.assertEqual(self.client.get("/api/moods?range=year").status_code, 400)
        self.assertEqual(self._count("mood_entries"), 0)

    def test_journal_crud_search_filter_and_consent(self) -> None:
        # Consent rejection
        self.assertEqual(
            self.client.post("/api/journal", json={"consent": False, "title": "T", "content": "C"}).status_code,
            403,
        )
        self.assertEqual(self._count("journal_entries"), 0)

        # Create 2 entries
        c1 = self.client.post(
            "/api/journal",
            json={"consent": True, "title": "Morning walk", "content": "Felt peaceful in the park.", "emotions": ["calm", "grateful"]},
        )
        c2 = self.client.post(
            "/api/journal",
            json={"consent": True, "title": "Work deadline", "content": "Tight sprint caused tension.", "emotions": ["stressed"]},
        )
        self.assertEqual(c1.status_code, 201)
        self.assertEqual(c2.status_code, 201)
        id1 = c1.get_json()["id"]

        # Search
        search_res = self.client.get("/api/journal?search=park").get_json()
        self.assertEqual(search_res["count"], 1)
        self.assertEqual(search_res["entries"][0]["id"], id1)

        # Emotion filter
        emo_res = self.client.get("/api/journal?emotion=stressed").get_json()
        self.assertEqual(emo_res["count"], 1)
        self.assertEqual(emo_res["entries"][0]["title"], "Work deadline")

        # Edit requires consent
        self.assertEqual(
            self.client.put(f"/api/journal/{id1}", json={"consent": False, "title": "X", "content": "Y"}).status_code,
            403,
        )
        upd = self.client.put(
            f"/api/journal/{id1}",
            json={"consent": True, "title": "Morning walk (updated)", "content": "Still calm.", "emotions": ["calm"]},
        )
        self.assertEqual(upd.status_code, 200)
        self.assertEqual(upd.get_json()["title"], "Morning walk (updated)")

        # Delete
        self.assertEqual(self.client.delete(f"/api/journal/{id1}").status_code, 200)
        self.assertEqual(self.client.delete(f"/api/journal/{id1}").status_code, 404)
        self.assertEqual(self._count("journal_entries"), 1)

    def test_journal_validation_and_sql_injection_safety(self) -> None:
        injection = "'); DROP TABLE journal_entries; --"
        created = self.client.post(
            "/api/journal",
            json={"consent": True, "title": injection, "content": "Safe note.", "emotions": []},
        )
        self.assertEqual(created.status_code, 201)
        self.assertEqual(self._count("journal_entries"), 1)

        bad_search = self.client.get("/api/journal?search=%27%20OR%201=1%20--")
        self.assertEqual(bad_search.status_code, 200)
        self.assertEqual(bad_search.get_json()["count"], 0)

        self.assertEqual(
            self.client.post("/api/journal", json={"consent": True, "title": " ", "content": "Hi"}).status_code,
            400,
        )
        self.assertEqual(self.client.get("/api/journal?emotion=bogus").status_code, 400)

    def test_breathing_crud_and_validation(self) -> None:
        self.assertEqual(
            self.client.post(
                "/api/breathing",
                json={"consent": False, "exercise_type": "box", "duration_seconds": 64, "cycles_completed": 4},
            ).status_code,
            403,
        )
        for bad in (
            {"consent": True, "exercise_type": "invalid", "duration_seconds": 60, "cycles_completed": 3},
            {"consent": True, "exercise_type": "box", "duration_seconds": 5, "cycles_completed": 1},
            {"consent": True, "exercise_type": "4-7-8", "duration_seconds": 60, "cycles_completed": 0},
        ):
            self.assertEqual(self.client.post("/api/breathing", json=bad).status_code, 400)

        saved = self.client.post(
            "/api/breathing",
            json={"consent": True, "exercise_type": "box", "duration_seconds": 64, "cycles_completed": 4},
        )
        self.assertEqual(saved.status_code, 201)
        sid = saved.get_json()["id"]

        listed = self.client.get("/api/breathing").get_json()
        self.assertEqual(listed["count"], 1)
        self.assertEqual(listed["total_seconds"], 64)
        self.assertEqual(listed["total_cycles"], 4)

        self.assertEqual(self.client.delete(f"/api/breathing/{sid}").status_code, 200)
        self.assertEqual(self.client.delete(f"/api/breathing/{sid}").status_code, 404)

    def test_wellness_summary_aggregates_all_pillars(self) -> None:
        today = datetime.now(timezone.utc).date().isoformat()
        self.client.post("/api/moods", json={"consent": True, "entry_date": today, "mood_score": 7, "emotions": ["calm"]})
        self.client.post("/api/journal", json={"consent": True, "title": "Check-in", "content": "Doing alright.", "emotions": ["hopeful"]})
        self.client.post("/api/breathing", json={"consent": True, "exercise_type": "deep", "duration_seconds": 120, "cycles_completed": 10})

        summary = self.client.get("/api/wellness/summary")
        self.assertEqual(summary.status_code, 200)
        body = summary.get_json()
        self.assertEqual(body["latest_mood"]["mood_score"], 7)
        self.assertEqual(body["weekly_mood_average"], 7.0)
        self.assertEqual(body["weekly_mood_count"], 1)
        self.assertEqual(len(body["mood_series_7d"]), 1)
        self.assertEqual(body["journal_total"], 1)
        self.assertEqual(body["journal_this_week"], 1)
        self.assertEqual(body["breathing_sessions_total"], 1)
        self.assertEqual(body["breathing_sessions_this_week"], 1)
        self.assertEqual(body["breathing_minutes_this_week"], 2.0)

    def test_database_error_does_not_leak_private_content(self) -> None:
        with patch(
            "app.services.wellness_service.insert_journal_entry",
            side_effect=sqlite3.OperationalError("private db path"),
        ):
            resp = self.client.post(
                "/api/journal",
                json={"consent": True, "title": "Secret", "content": "Private reflection"},
            )
        self.assertEqual(resp.status_code, 500)
        text = resp.get_data(as_text=True)
        self.assertNotIn("private db path", text)
        self.assertNotIn("Private reflection", text)


if __name__ == "__main__":
    unittest.main()
