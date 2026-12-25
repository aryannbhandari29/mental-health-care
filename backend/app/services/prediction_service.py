"""ML prediction service for loading the trained pipeline and serving estimates."""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import joblib
import pandas as pd

MALE_TOKENS = {
    "male",
    "m",
    "man",
    "cis male",
    "cis man",
    "male (cis)",
    "make",
    "mal",
    "maile",
    "mail",
    "malr",
    "msle",
    "male-ish",
    "something kinda male?",
    "ostensibly male, unsure what that really means",
    "guy (-ish) ^_^",
}
FEMALE_TOKENS = {
    "female",
    "f",
    "woman",
    "cis female",
    "cis-female/femme",
    "female (cis)",
    "femake",
    "femail",
    "female (trans)",
    "trans-female",
    "trans woman",
}


class PredictionServiceError(Exception):
    """Base exception for prediction service errors."""


class PredictionValidationError(PredictionServiceError):
    """Raised when prediction inputs fail validation."""


class ModelNotAvailableError(PredictionServiceError):
    """Raised when the trained model artifact or metadata cannot be loaded."""


def normalize_gender_input(value: Any) -> str:
    """Validate and normalize a free-text Gender value to male/female/other."""
    if not isinstance(value, str) or not value.strip():
        raise PredictionValidationError("'Gender' must be a non-empty string.")
    cleaned = value.strip().lower()
    if cleaned in MALE_TOKENS:
        return "male"
    if cleaned in FEMALE_TOKENS:
        return "female"
    return "other"


class PredictionService:
    """Loads a saved scikit-learn pipeline once and performs validated inference."""

    def __init__(self, model_path: str | Path, metadata_path: str | Path) -> None:
        self.model_path = Path(model_path)
        self.metadata_path = Path(metadata_path)
        self._pipeline: Any | None = None
        self._metadata: dict[str, Any] | None = None

    def load(self) -> None:
        """Load model artifact and metadata from disk."""
        if not self.model_path.exists():
            raise ModelNotAvailableError(
                "Prediction model artifact is not available. Train the model first."
            )
        if not self.metadata_path.exists():
            raise ModelNotAvailableError(
                "Prediction model metadata is not available. Train the model first."
            )

        try:
            metadata = json.loads(self.metadata_path.read_text(encoding="utf-8"))
            pipeline = joblib.load(self.model_path)
        except Exception as exc:  # pragma: no cover - defensive load guard
            raise ModelNotAvailableError(
                "Prediction model failed to load."
            ) from exc

        self._metadata = metadata
        self._pipeline = pipeline

    def ensure_loaded(self) -> None:
        """Lazily load model and metadata if not already in memory."""
        if self._pipeline is None or self._metadata is None:
            self.load()

    @property
    def metadata(self) -> dict[str, Any]:
        """Return loaded model metadata."""
        self.ensure_loaded()
        assert self._metadata is not None
        return self._metadata

    def _validate_and_prepare_row(self, payload: Any) -> pd.DataFrame:
        """Validate incoming JSON payload and return a single-row DataFrame."""
        if not isinstance(payload, dict):
            raise PredictionValidationError("Request body must be a JSON object.")

        metadata = self.metadata
        feature_columns: list[str] = metadata["feature_columns"]
        optional_features = set(metadata.get("optional_features", []))
        numeric_specs: dict[str, dict[str, float]] = metadata.get("numeric_features", {})
        allowed_categories: dict[str, list[str]] = metadata.get("allowed_categories", {})

        allowed_fields = set(feature_columns)
        unexpected_fields = sorted(set(payload.keys()) - allowed_fields)
        if unexpected_fields:
            joined = ", ".join(unexpected_fields)
            raise PredictionValidationError(f"Unexpected field(s): {joined}.")

        row: dict[str, Any] = {}
        for col in feature_columns:
            raw_value = payload.get(col)

            if raw_value is None:
                if col in optional_features:
                    row[col] = None
                    continue
                raise PredictionValidationError(f"'{col}' is required.")

            if col in numeric_specs:
                if isinstance(raw_value, bool) or not isinstance(raw_value, (int, float)):
                    raise PredictionValidationError(f"'{col}' must be a number.")
                numeric_value = float(raw_value)
                min_val = numeric_specs[col]["min"]
                max_val = numeric_specs[col]["max"]
                if (
                    not math.isfinite(numeric_value)
                    or numeric_value < min_val
                    or numeric_value > max_val
                ):
                    raise PredictionValidationError(
                        f"'{col}' must be a finite number between {min_val} and {max_val}."
                    )
                row[col] = numeric_value
                continue

            if col == "Gender":
                row[col] = normalize_gender_input(raw_value)
                continue

            if not isinstance(raw_value, str):
                raise PredictionValidationError(f"'{col}' must be a string.")
            cleaned = raw_value.strip()
            if not cleaned:
                if col in optional_features:
                    row[col] = None
                    continue
                raise PredictionValidationError(f"'{col}' must not be empty.")

            valid_values = allowed_categories.get(col, [])
            if valid_values and cleaned not in valid_values:
                allowed_list = ", ".join(valid_values)
                raise PredictionValidationError(
                    f"Invalid value '{cleaned}' for '{col}'. Allowed values: {allowed_list}."
                )
            row[col] = cleaned

        return pd.DataFrame([row], columns=feature_columns)

    def predict(self, payload: Any) -> dict[str, Any]:
        """Validate input, run inference, and return informational estimate.

        This method never persists data to SQLite.
        """
        self.ensure_loaded()
        assert self._pipeline is not None
        assert self._metadata is not None

        input_df = self._validate_and_prepare_row(payload)

        predicted_label = str(self._pipeline.predict(input_df)[0])
        probabilities_arr = self._pipeline.predict_proba(input_df)[0]
        classifier = self._pipeline.named_steps["classifier"]
        classes = [str(c) for c in classifier.classes_]

        estimated_probabilities = {
            label: round(float(prob), 4)
            for label, prob in zip(classes, probabilities_arr)
        }

        return {
            "predicted_category": predicted_label,
            "estimated_probabilities": estimated_probabilities,
            "model_version": self._metadata["model_version"],
            "target": self._metadata["target_column"],
            "persisted": False,
            "disclaimer": self._metadata.get(
                "disclaimer",
                "Educational and informational estimate only. Not a clinical diagnosis.",
            ),
        }
