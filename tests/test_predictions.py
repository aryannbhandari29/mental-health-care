"""Automated tests for Milestone 4 (ML model loading, prediction API, validation)."""

from __future__ import annotations

import json
import sqlite3
import sys
import tempfile
import unittest
from contextlib import closing
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import create_app  # noqa: E402
from app.config import TestingConfig  # noqa: E402
from app.services.prediction_service import (  # noqa: E402
    ModelNotAvailableError,
    PredictionService,
)

MODEL_PATH = BACKEND_DIR / "ml_models" / "mental_health_rf.joblib"
METADATA_PATH = BACKEND_DIR / "ml_models" / "model_metadata.json"


def _valid_sample_payload() -> dict[str, object]:
    """Return a valid OSMI 2014 survey-shaped input payload."""
    return {
        "Age": 29,
        "Gender": "Female",
        "self_employed": "No",
        "family_history": "Yes",
        "work_interfere": "Sometimes",
        "no_employees": "26-100",
        "remote_work": "No",
        "tech_company": "Yes",
        "benefits": "Yes",
        "care_options": "Yes",
        "wellness_program": "No",
        "seek_help": "Don't know",
        "anonymity": "Yes",
        "leave": "Somewhat easy",
        "mental_health_consequence": "No",
        "phys_health_consequence": "No",
        "coworkers": "Some of them",
        "supervisor": "Yes",
        "mental_health_interview": "No",
        "phys_health_interview": "Maybe",
        "mental_vs_physical": "Yes",
        "obs_consequence": "No",
    }


class PredictionApiTestCase(unittest.TestCase):
    """Tests covering model artifact loading, POST /api/predict, and privacy."""

    def setUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        self.db_path = Path(self._tmpdir.name) / "test_predict.db"

        class LocalTestConfig(TestingConfig):
            DATABASE_PATH = str(self.db_path)

        self.app = create_app(LocalTestConfig)
        self.client = self.app.test_client()

    def tearDown(self) -> None:
        self._tmpdir.cleanup()

    def _row_count(self) -> int:
        with closing(sqlite3.connect(str(self.db_path))) as conn:
            return conn.execute("SELECT COUNT(*) FROM assessments;").fetchone()[0]

    def test_model_artifacts_and_metadata_exist_and_load(self) -> None:
        self.assertTrue(MODEL_PATH.exists(), f"Missing model artifact: {MODEL_PATH}")
        self.assertTrue(METADATA_PATH.exists(), f"Missing metadata file: {METADATA_PATH}")

        service = PredictionService(MODEL_PATH, METADATA_PATH)
        service.load()
        metadata = service.metadata

        self.assertEqual(metadata["algorithm"], "RandomForestClassifier")
        self.assertEqual(metadata["target_column"], "treatment")
        self.assertIn("model_version", metadata)
        metrics = metadata["metrics"]
        for key in (
            "test_accuracy",
            "test_precision_positive_yes",
            "test_recall_positive_yes",
            "test_f1_positive_yes",
            "confusion_matrix",
        ):
            self.assertIn(key, metrics)
        self.assertEqual(
            metadata["split_sizes"]["train_rows"] + metadata["split_sizes"]["test_rows"],
            metadata["dataset"]["usable_rows"],
        )
        for col, values in metadata["allowed_categories"].items():
            self.assertNotIn("nan", values, f"Unexpected 'nan' category in {col}")

    def test_missing_model_raises_model_not_available(self) -> None:
        service = PredictionService(
            Path(self._tmpdir.name) / "missing.joblib",
            Path(self._tmpdir.name) / "missing.json",
        )
        with self.assertRaises(ModelNotAvailableError):
            service.load()

        class MissingModelConfig(TestingConfig):
            DATABASE_PATH = str(self.db_path)
            MODEL_PATH = str(Path(self._tmpdir.name) / "missing.joblib")
            MODEL_METADATA_PATH = str(Path(self._tmpdir.name) / "missing.json")

        app = create_app(MissingModelConfig)
        resp = app.test_client().post("/api/predict", json=_valid_sample_payload())
        self.assertEqual(resp.status_code, 503)
        self.assertEqual(resp.get_json()["error"], "Service Unavailable")

    def test_predict_returns_category_probabilities_version_and_does_not_persist(self) -> None:
        response = self.client.post("/api/predict", json=_valid_sample_payload())
        self.assertEqual(response.status_code, 200)

        body = response.get_json()
        self.assertIn(body["predicted_category"], {"Yes", "No"})
        probs = body["estimated_probabilities"]
        self.assertEqual(set(probs.keys()), {"No", "Yes"})
        for prob in probs.values():
            self.assertIsInstance(prob, (int, float))
            self.assertGreaterEqual(prob, 0.0)
            self.assertLessEqual(prob, 1.0)
        self.assertAlmostEqual(sum(probs.values()), 1.0, places=3)

        metadata = json.loads(METADATA_PATH.read_text(encoding="utf-8"))
        self.assertEqual(body["model_version"], metadata["model_version"])
        self.assertFalse(body["persisted"])
        self.assertIn("disclaimer", body)

        # Privacy check: prediction must NOT be saved to SQLite automatically.
        self.assertEqual(self._row_count(), 0)

    def test_predict_allows_optional_fields_missing_or_null(self) -> None:
        payload = _valid_sample_payload()
        del payload["self_employed"]
        payload["work_interfere"] = None

        response = self.client.post("/api/predict", json=payload)
        self.assertEqual(response.status_code, 200)
        self.assertIn(response.get_json()["predicted_category"], {"Yes", "No"})
        self.assertEqual(self._row_count(), 0)

    def test_predict_normalizes_gender_variants(self) -> None:
        for variant in ("m", "Male (CIS)", "woman", "F", "non-binary"):
            with self.subTest(gender=variant):
                payload = _valid_sample_payload()
                payload["Gender"] = variant
                resp = self.client.post("/api/predict", json=payload)
                self.assertEqual(resp.status_code, 200)

    def test_predict_validation_rejects_invalid_and_missing_inputs(self) -> None:
        invalid_cases: list[tuple[str, object]] = [
            ("list body", []),
            ("missing Age", {k: v for k, v in _valid_sample_payload().items() if k != "Age"}),
            ("Age below min", {**_valid_sample_payload(), "Age": 12}),
            ("Age above max", {**_valid_sample_payload(), "Age": 150}),
            ("Age boolean", {**_valid_sample_payload(), "Age": True}),
            ("Age string", {**_valid_sample_payload(), "Age": "29"}),
            ("blank Gender", {**_valid_sample_payload(), "Gender": "   "}),
            ("numeric Gender", {**_valid_sample_payload(), "Gender": 1}),
            ("invalid category", {**_valid_sample_payload(), "benefits": "Maybe"}),
            (
                "unexpected PII field",
                {**_valid_sample_payload(), "email": "person@example.com"},
            ),
            (
                "missing required category",
                {k: v for k, v in _valid_sample_payload().items() if k != "family_history"},
            ),
        ]

        for label, bad_payload in invalid_cases:
            with self.subTest(case=label):
                resp = self.client.post("/api/predict", json=bad_payload)
                self.assertEqual(resp.status_code, 400)
                self.assertEqual(self._row_count(), 0)

        raw_resp = self.client.post(
            "/api/predict",
            data="{invalid json",
            content_type="application/json",
        )
        self.assertEqual(raw_resp.status_code, 400)

    def test_prediction_can_be_saved_only_with_explicit_consent(self) -> None:
        sample = _valid_sample_payload()
        pred = self.client.post("/api/predict", json=sample).get_json()
        self.assertEqual(self._row_count(), 0)

        # Declined consent rejects saving.
        declined = self.client.post(
            "/api/assessments",
            json={
                "consent": False,
                "assessment_data": sample,
                "predicted_category": pred["predicted_category"],
                "estimated_probabilities": pred["estimated_probabilities"],
                "model_version": pred["model_version"],
            },
        )
        self.assertEqual(declined.status_code, 403)
        self.assertEqual(self._row_count(), 0)

        # Explicit consent persists cleanly.
        saved = self.client.post(
            "/api/assessments",
            json={
                "consent": True,
                "assessment_data": sample,
                "predicted_category": pred["predicted_category"],
                "estimated_probabilities": pred["estimated_probabilities"],
                "model_version": pred["model_version"],
            },
        )
        self.assertEqual(saved.status_code, 201)
        self.assertEqual(self._row_count(), 1)
        self.assertEqual(saved.get_json()["model_version"], pred["model_version"])


if __name__ == "__main__":
    unittest.main()
