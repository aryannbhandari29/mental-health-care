"""Automated tests for Milestone 2 & Milestone 3 (SQLite & Assessments API)."""

from __future__ import annotations

import json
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


class AssessmentApiTestCase(unittest.TestCase):
    """Integration tests covering DB initialization, consent, CRUD, and validation."""

    def setUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        self.db_path = Path(self._tmpdir.name) / "test_mental_health.db"

        class LocalTestConfig(TestingConfig):
            DATABASE_PATH = str(self.db_path)

        self.app = create_app(LocalTestConfig)
        self.client = self.app.test_client()

    def tearDown(self) -> None:
        self._tmpdir.cleanup()

    def _row_count(self) -> int:
        with closing(sqlite3.connect(str(self.db_path))) as conn:
            return conn.execute("SELECT COUNT(*) FROM assessments;").fetchone()[0]

    def test_health_endpoint_preserved(self) -> None:
        response = self.client.get("/api/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.get_json(),
            {
                "status": "ok",
                "service": "mental-health-care-api",
                "version": "0.1.0",
            },
        )

    def test_database_initializes_assessments_schema(self) -> None:
        self.assertTrue(self.db_path.exists())
        with closing(sqlite3.connect(str(self.db_path))) as conn:
            columns = [
                row[1]
                for row in conn.execute("PRAGMA table_info(assessments);").fetchall()
            ]
        self.assertEqual(
            columns,
            [
                "id",
                "student_id",
                "created_at",
                "assessment_data",
                "predicted_category",
                "estimated_probabilities",
                "model_version",
            ],
        )

    def test_in_memory_testing_config_works(self) -> None:
        mem_app = create_app(TestingConfig)
        mem_client = mem_app.test_client()
        try:
            create_resp = mem_client.post(
                "/api/assessments",
                json={"consent": True, "assessment_data": {"mood": "calm"}},
            )
            self.assertEqual(create_resp.status_code, 201)
            list_resp = mem_client.get("/api/assessments")
            self.assertEqual(list_resp.status_code, 200)
            self.assertEqual(list_resp.get_json()["count"], 1)
        finally:
            conn = mem_app.extensions.pop("sqlite_memory_conn", None)
            if conn is not None:
                conn.close()

    def test_save_assessment_with_consent_and_placeholders(self) -> None:
        payload = {
            "consent": True,
            "assessment_data": {"sleep_hours": 7, "stress_level": 2},
        }
        response = self.client.post("/api/assessments", json=payload)
        self.assertEqual(response.status_code, 201)

        body = response.get_json()
        self.assertIsInstance(body["id"], int)
        self.assertIn("T", body["created_at"])
        self.assertEqual(body["assessment_data"], payload["assessment_data"])
        self.assertEqual(body["predicted_category"], "pending_ml_model")
        self.assertEqual(body["estimated_probabilities"], {})
        self.assertEqual(body["model_version"], "pending-ml-model")
        self.assertEqual(self._row_count(), 1)

        # Verify raw DB columns store valid JSON strings
        with closing(sqlite3.connect(str(self.db_path))) as conn:
            row = conn.execute(
                "SELECT assessment_data, estimated_probabilities FROM assessments WHERE id = ?;",
                (body["id"],),
            ).fetchone()
        self.assertEqual(json.loads(row[0]), payload["assessment_data"])
        self.assertEqual(json.loads(row[1]), {})

    def test_save_assessment_with_explicit_placeholder_prediction(self) -> None:
        payload = {
            "consent": True,
            "assessment_data": {"sleep_hours": 6, "mood": 3},
            "predicted_category": "moderate",
            "estimated_probabilities": {"low": 0.2, "moderate": 0.65, "high": 0.15},
            "model_version": "placeholder-0.0.1",
        }
        response = self.client.post("/api/assessments", json=payload)
        self.assertEqual(response.status_code, 201)

        body = response.get_json()
        self.assertEqual(body["predicted_category"], "moderate")
        self.assertEqual(
            body["estimated_probabilities"],
            {"low": 0.2, "moderate": 0.65, "high": 0.15},
        )
        self.assertEqual(body["model_version"], "placeholder-0.0.1")

    def test_retrieve_assessments_ordered_newest_first_and_limit(self) -> None:
        first = self.client.post(
            "/api/assessments",
            json={"consent": True, "assessment_data": {"entry": 1}},
        ).get_json()
        second = self.client.post(
            "/api/assessments",
            json={"consent": True, "assessment_data": {"entry": 2}},
        ).get_json()

        list_resp = self.client.get("/api/assessments")
        self.assertEqual(list_resp.status_code, 200)
        body = list_resp.get_json()
        self.assertEqual(body["count"], 2)
        self.assertEqual([item["id"] for item in body["assessments"]], [second["id"], first["id"]])

        limited_resp = self.client.get("/api/assessments?limit=1")
        self.assertEqual(limited_resp.status_code, 200)
        limited_body = limited_resp.get_json()
        self.assertEqual(limited_body["count"], 1)
        self.assertEqual(limited_body["assessments"][0]["id"], second["id"])

        bad_limit = self.client.get("/api/assessments?limit=abc")
        self.assertEqual(bad_limit.status_code, 400)
        out_of_range_limit = self.client.get("/api/assessments?limit=0")
        self.assertEqual(out_of_range_limit.status_code, 400)

    def test_delete_assessment_and_missing_id(self) -> None:
        created = self.client.post(
            "/api/assessments",
            json={"consent": True, "assessment_data": {"entry": "to-delete"}},
        ).get_json()
        record_id = created["id"]

        delete_resp = self.client.delete(f"/api/assessments/{record_id}")
        self.assertEqual(delete_resp.status_code, 200)
        self.assertEqual(delete_resp.get_json(), {"deleted": True, "id": record_id})
        self.assertEqual(self._row_count(), 0)

        missing_resp = self.client.delete(f"/api/assessments/{record_id}")
        self.assertEqual(missing_resp.status_code, 404)
        self.assertEqual(missing_resp.get_json()["error"], "Not Found")

        zero_resp = self.client.delete("/api/assessments/0")
        self.assertEqual(zero_resp.status_code, 400)

        invalid_id_resp = self.client.delete("/api/assessments/not-a-number")
        self.assertEqual(invalid_id_resp.status_code, 404)
        self.assertTrue(invalid_id_resp.is_json)

    def test_consent_false_is_rejected_and_not_persisted(self) -> None:
        response = self.client.post(
            "/api/assessments",
            json={
                "consent": False,
                "assessment_data": {"sleep_hours": 5},
            },
        )
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.get_json()["error"], "Forbidden")
        self.assertEqual(self._row_count(), 0)

    def test_missing_or_invalid_consent_is_rejected(self) -> None:
        cases = [
            {"assessment_data": {"sleep_hours": 7}},
            {"consent": "true", "assessment_data": {"sleep_hours": 7}},
            {"consent": 1, "assessment_data": {"sleep_hours": 7}},
            {"consent": None, "assessment_data": {"sleep_hours": 7}},
        ]
        for payload in cases:
            with self.subTest(payload=payload):
                response = self.client.post("/api/assessments", json=payload)
                self.assertEqual(response.status_code, 400)
                self.assertEqual(self._row_count(), 0)

    def test_validation_rejects_invalid_payloads(self) -> None:
        invalid_payloads = [
            [],
            {"consent": True},
            {"consent": True, "assessment_data": {}},
            {"consent": True, "assessment_data": "not-an-object"},
            {"consent": True, "assessment_data": {"a": 1}, "email": "user@example.com"},
            {"consent": True, "assessment_data": {"a": 1}, "predicted_category": "   "},
            {"consent": True, "assessment_data": {"a": 1}, "predicted_category": 123},
            {"consent": True, "assessment_data": {"a": 1}, "model_version": ""},
            {"consent": True, "assessment_data": {"a": 1}, "estimated_probabilities": [0.5]},
            {
                "consent": True,
                "assessment_data": {"a": 1},
                "estimated_probabilities": {"low": 1.2},
            },
            {
                "consent": True,
                "assessment_data": {"a": 1},
                "estimated_probabilities": {"low": -0.1},
            },
            {
                "consent": True,
                "assessment_data": {"a": 1},
                "estimated_probabilities": {"low": True},
            },
        ]
        for payload in invalid_payloads:
            with self.subTest(payload=payload):
                response = self.client.post("/api/assessments", json=payload)
                self.assertEqual(response.status_code, 400)
                self.assertEqual(self._row_count(), 0)

        # Invalid raw JSON body
        raw_resp = self.client.post(
            "/api/assessments",
            data="{not valid json",
            content_type="application/json",
        )
        self.assertEqual(raw_resp.status_code, 400)

        # Non-standard NaN JSON value
        nan_resp = self.client.post(
            "/api/assessments",
            data='{"consent": true, "assessment_data": {"score": NaN}}',
            content_type="application/json",
        )
        self.assertEqual(nan_resp.status_code, 400)
        self.assertEqual(self._row_count(), 0)

    def test_parameterized_queries_prevent_sql_injection(self) -> None:
        injection = "'); DROP TABLE assessments; --"
        response = self.client.post(
            "/api/assessments",
            json={
                "consent": True,
                "assessment_data": {"note": injection},
                "predicted_category": injection,
            },
        )
        self.assertEqual(response.status_code, 201)
        body = response.get_json()
        self.assertEqual(body["assessment_data"]["note"], injection)
        self.assertEqual(body["predicted_category"], injection)
        self.assertEqual(self._row_count(), 1)

    def test_database_errors_do_not_leak_internal_details(self) -> None:
        with patch(
            "app.services.assessment_service.insert_assessment",
            side_effect=sqlite3.OperationalError("secret table details"),
        ):
            response = self.client.post(
                "/api/assessments",
                json={"consent": True, "assessment_data": {"mood": "ok"}},
            )
        self.assertEqual(response.status_code, 500)
        text = response.get_data(as_text=True)
        self.assertNotIn("secret table details", text)
        self.assertEqual(
            response.get_json(),
            {
                "error": "Internal Server Error",
                "message": "A database error occurred.",
            },
        )


if __name__ == "__main__":
    unittest.main()
