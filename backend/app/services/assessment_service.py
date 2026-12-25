"""Business logic, validation, and consent checks for assessment persistence."""

from __future__ import annotations

import json
import math
import sqlite3
from datetime import datetime, timezone
from typing import Any

from app.database import get_db
from app.database.assessment_repository import (
    delete_assessment_by_id,
    fetch_assessment_by_id,
    fetch_assessments,
    insert_assessment,
)
from app.services.student_auth_service import resolve_current_student_id

ALLOWED_CREATE_FIELDS = frozenset(
    {
        "consent",
        "assessment_data",
        "predicted_category",
        "estimated_probabilities",
        "model_version",
    }
)

PLACEHOLDER_PREDICTED_CATEGORY = "pending_ml_model"
PLACEHOLDER_ESTIMATED_PROBABILITIES: dict[str, float] = {}
PLACEHOLDER_MODEL_VERSION = "pending-ml-model"

MAX_CATEGORY_LENGTH = 100
MAX_MODEL_VERSION_LENGTH = 64
MAX_ASSESSMENT_JSON_BYTES = 16 * 1024
MAX_LIMIT = 100


class AssessmentServiceError(Exception):
    """Base error for assessment service failures."""


class ValidationError(AssessmentServiceError):
    """Raised when incoming assessment data fails validation."""


class ConsentRequiredError(AssessmentServiceError):
    """Raised when attempting to persist data without explicit user consent."""


class AssessmentNotFoundError(AssessmentServiceError):
    """Raised when a requested assessment record does not exist."""


def _validate_json_serializable(value: Any, field_name: str, max_bytes: int | None = None) -> str:
    """Serialize a Python value as strict JSON (no NaN/Infinity)."""
    try:
        serialized = json.dumps(value, allow_nan=False, separators=(",", ":"))
    except (TypeError, ValueError) as exc:
        raise ValidationError(f"'{field_name}' must contain valid JSON values.") from exc

    if max_bytes is not None and len(serialized.encode("utf-8")) > max_bytes:
        raise ValidationError(f"'{field_name}' exceeds the maximum allowed size.")

    return serialized


def _validate_non_empty_string(value: Any, field_name: str, max_length: int) -> str:
    """Ensure a value is a non-empty string within length limits."""
    if not isinstance(value, str):
        raise ValidationError(f"'{field_name}' must be a string.")
    cleaned = value.strip()
    if not cleaned:
        raise ValidationError(f"'{field_name}' must not be empty.")
    if len(cleaned) > max_length:
        raise ValidationError(f"'{field_name}' must be at most {max_length} characters.")
    return cleaned


def _validate_probabilities(value: Any) -> dict[str, float]:
    """Validate optional estimated_probabilities mapping."""
    if not isinstance(value, dict):
        raise ValidationError("'estimated_probabilities' must be a JSON object.")

    validated: dict[str, float] = {}
    for key, prob in value.items():
        if not isinstance(key, str) or not key.strip():
            raise ValidationError("'estimated_probabilities' keys must be non-empty strings.")
        if isinstance(prob, bool) or not isinstance(prob, (int, float)):
            raise ValidationError(
                f"Probability for '{key}' must be a number between 0 and 1."
            )
        numeric = float(prob)
        if not math.isfinite(numeric) or numeric < 0.0 or numeric > 1.0:
            raise ValidationError(
                f"Probability for '{key}' must be a finite number between 0 and 1."
            )
        validated[key.strip()] = numeric

    return validated


def _serialize_row(row: sqlite3.Row) -> dict[str, Any]:
    """Convert a SQLite Row into a JSON-ready dictionary."""
    return {
        "id": row["id"],
        "created_at": row["created_at"],
        "assessment_data": json.loads(row["assessment_data"]),
        "predicted_category": row["predicted_category"],
        "estimated_probabilities": json.loads(row["estimated_probabilities"]),
        "model_version": row["model_version"],
    }


def save_assessment(payload: Any) -> dict[str, Any]:
    """Validate consent and payload, then persist an assessment record."""
    if not isinstance(payload, dict):
        raise ValidationError("Request body must be a JSON object.")

    unexpected_fields = sorted(set(payload.keys()) - ALLOWED_CREATE_FIELDS)
    if unexpected_fields:
        joined = ", ".join(unexpected_fields)
        raise ValidationError(f"Unexpected field(s): {joined}.")

    if "consent" not in payload:
        raise ValidationError("'consent' is required and must be a boolean.")
    consent = payload["consent"]
    if not isinstance(consent, bool):
        raise ValidationError("'consent' must be a boolean (true or false).")
    if consent is False:
        raise ConsentRequiredError(
            "Explicit user consent is required to save assessment data."
        )

    if "assessment_data" not in payload:
        raise ValidationError("'assessment_data' is required.")
    assessment_data = payload["assessment_data"]
    if not isinstance(assessment_data, dict) or not assessment_data:
        raise ValidationError("'assessment_data' must be a non-empty JSON object.")

    assessment_data_json = _validate_json_serializable(
        assessment_data,
        "assessment_data",
        max_bytes=MAX_ASSESSMENT_JSON_BYTES,
    )

    raw_category = payload.get("predicted_category")
    predicted_category = (
        PLACEHOLDER_PREDICTED_CATEGORY
        if raw_category is None
        else _validate_non_empty_string(raw_category, "predicted_category", MAX_CATEGORY_LENGTH)
    )

    raw_probabilities = payload.get("estimated_probabilities")
    estimated_probabilities = (
        PLACEHOLDER_ESTIMATED_PROBABILITIES
        if raw_probabilities is None
        else _validate_probabilities(raw_probabilities)
    )
    estimated_probabilities_json = _validate_json_serializable(
        estimated_probabilities,
        "estimated_probabilities",
    )

    raw_version = payload.get("model_version")
    model_version = (
        PLACEHOLDER_MODEL_VERSION
        if raw_version is None
        else _validate_non_empty_string(raw_version, "model_version", MAX_MODEL_VERSION_LENGTH)
    )

    created_at = datetime.now(timezone.utc).isoformat()
    student_id = resolve_current_student_id()
    conn = get_db()
    new_id = insert_assessment(
        conn,
        created_at=created_at,
        assessment_data_json=assessment_data_json,
        predicted_category=predicted_category,
        estimated_probabilities_json=estimated_probabilities_json,
        model_version=model_version,
        student_id=student_id,
    )
    row = fetch_assessment_by_id(conn, new_id, student_id=student_id)
    if row is None:
        raise AssessmentServiceError("Failed to retrieve newly saved assessment.")

    return _serialize_row(row)


def list_assessments(limit_param: str | None = None) -> list[dict[str, Any]]:
    """Retrieve saved assessments, optionally capped by a validated limit."""
    limit: int | None = None
    if limit_param is not None:
        try:
            limit = int(limit_param)
        except ValueError as exc:
            raise ValidationError("'limit' query parameter must be an integer.") from exc
        if limit < 1 or limit > MAX_LIMIT:
            raise ValidationError(f"'limit' query parameter must be between 1 and {MAX_LIMIT}.")

    student_id = resolve_current_student_id()
    conn = get_db()
    rows = fetch_assessments(conn, limit=limit, student_id=student_id)
    return [_serialize_row(row) for row in rows]


def delete_assessment(assessment_id: int) -> None:
    """Delete an assessment by ID or raise AssessmentNotFoundError."""
    if assessment_id < 1:
        raise ValidationError("Assessment ID must be a positive integer.")

    student_id = resolve_current_student_id()
    conn = get_db()
    deleted = delete_assessment_by_id(conn, assessment_id, student_id=student_id)
    if not deleted:
        raise AssessmentNotFoundError(f"Assessment with id {assessment_id} was not found.")
