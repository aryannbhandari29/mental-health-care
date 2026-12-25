"""Validated PHQ-9 and GAD-7 screening definitions, server-side scoring, and persistence.

Instruments:
    - PHQ-9 (Patient Health Questionnaire-9): Kroenke, Spitzer & Williams (2001).
    - GAD-7 (Generalized Anxiety Disorder-7): Spitzer, Kroenke, Williams & Löwe (2006).

Both instruments are validated public-domain screening tools, NOT diagnostic
instruments. Automated scores alone must never be used to determine immediate
safety; any endorsement of PHQ-9 item 9 triggers compassionate urgent safety
guidance independent of total score.
"""

from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from typing import Any

from app.database import get_db
from app.database.screening_repository import (
    delete_screening_by_id,
    fetch_screening_by_id,
    fetch_screenings,
    insert_screening,
)
from app.services.student_auth_service import resolve_current_student_id

ALLOWED_SCORE_FIELDS = frozenset({"answers"})
ALLOWED_SAVE_FIELDS = frozenset({"consent", "screening_type", "answers"})
VALID_ANSWER_VALUES = frozenset({0, 1, 2, 3})
MAX_LIMIT = 100

RESPONSE_OPTIONS: list[dict[str, Any]] = [
    {"value": 0, "label": "Not at all"},
    {"value": 1, "label": "Several days"},
    {"value": 2, "label": "More than half the days"},
    {"value": 3, "label": "Nearly every day"},
]

SCREENING_DISCLAIMER = (
    "This is a validated screening tool for informational and self-reflection "
    "purposes only — it is NOT a clinical diagnosis and does not replace care "
    "from a qualified mental health or medical professional. An automated score "
    "alone cannot determine immediate safety."
)

SAFETY_RESOURCES: list[dict[str, str]] = [
    {
        "region": "India — Tele-MANAS / Kiran",
        "contact": "14416 or 1-800-891-4416",
        "details": "24/7, free, confidential national mental health helpline.",
    },
    {
        "region": "US & Canada — 988 Suicide & Crisis Lifeline",
        "contact": "Call or text 988",
        "details": "24/7, free, confidential support.",
    },
    {
        "region": "UK — NHS 111 / Samaritans",
        "contact": "111 or 116 123",
        "details": "24/7 confidential mental health and crisis support.",
    },
    {
        "region": "International Directory",
        "contact": "https://findahelpline.com/",
        "details": "Find free, confidential crisis support in your country.",
    },
]

PHQ9_QUESTIONS: list[str] = [
    "Little interest or pleasure in doing things",
    "Feeling down, depressed, or hopeless",
    "Trouble falling or staying asleep, or sleeping too much",
    "Feeling tired or having little energy",
    "Poor appetite or overeating",
    "Feeling bad about yourself — or that you are a failure or have let yourself or your family down",
    "Trouble concentrating on things, such as reading the newspaper or watching television",
    "Moving or speaking so slowly that other people could have noticed? Or the opposite — being so fidgety or restless that you have been moving around a lot more than usual",
    "Thoughts that you would be better off dead or of hurting yourself in some way",
]

GAD7_QUESTIONS: list[str] = [
    "Feeling nervous, anxious or on edge",
    "Not being able to stop or control worrying",
    "Worrying too much about different things",
    "Trouble relaxing",
    "Being so restless that it is hard to sit still",
    "Becoming easily annoyed or irritable",
    "Feeling afraid as if something awful might happen",
]

PHQ9_SEVERITY_BANDS: list[dict[str, Any]] = [
    {
        "min": 0,
        "max": 4,
        "label": "Minimal depression",
        "explanation": (
            "Your responses fall in the minimal range on the PHQ-9 screening scale. "
            "Continue caring for your wellbeing and check in again if anything changes."
        ),
        "guidance": (
            "Maintain supportive daily routines such as rest, connection with trusted "
            "people, and movement. If something still feels heavy despite a low score, "
            "talking with a professional is always worthwhile."
        ),
    },
    {
        "min": 5,
        "max": 9,
        "label": "Mild depression",
        "explanation": (
            "Your responses fall in the mild range on the PHQ-9 screening scale, "
            "suggesting some noticeable low mood or energy symptoms over the last two weeks."
        ),
        "guidance": (
            "Consider monitoring how you feel over the coming weeks, leaning on trusted "
            "friends or family, and speaking with a healthcare provider or counselor if "
            "symptoms persist or begin affecting daily life."
        ),
    },
    {
        "min": 10,
        "max": 14,
        "label": "Moderate depression",
        "explanation": (
            "Your responses fall in the moderate range on the PHQ-9 screening scale, "
            "indicating symptoms that may meaningfully affect daily wellbeing."
        ),
        "guidance": (
            "Consider reaching out to a doctor, licensed therapist, or counselor to "
            "discuss what you have been experiencing and explore supportive next steps."
        ),
    },
    {
        "min": 15,
        "max": 19,
        "label": "Moderately severe depression",
        "explanation": (
            "Your responses fall in the moderately severe range on the PHQ-9 screening "
            "scale. Many people experiencing this level of symptoms benefit from "
            "professional care and active support."
        ),
        "guidance": (
            "Please consider scheduling a conversation with a qualified healthcare or "
            "mental health professional soon, and let a trusted person in your life "
            "know how you are feeling."
        ),
    },
    {
        "min": 20,
        "max": 27,
        "label": "Severe depression",
        "explanation": (
            "Your responses fall in the severe range on the PHQ-9 screening scale. "
            "You do not have to navigate this alone."
        ),
        "guidance": (
            "We strongly encourage reaching out promptly to a qualified healthcare or "
            "mental health professional for personalized support, and connecting with "
            "a trusted person or support helpline today."
        ),
    },
]

GAD7_SEVERITY_BANDS: list[dict[str, Any]] = [
    {
        "min": 0,
        "max": 4,
        "label": "Minimal anxiety",
        "explanation": (
            "Your responses fall in the minimal range on the GAD-7 screening scale."
        ),
        "guidance": (
            "Continue practices that support calm and balance. If worry still feels "
            "difficult to manage despite a low score, support is always available."
        ),
    },
    {
        "min": 5,
        "max": 9,
        "label": "Mild anxiety",
        "explanation": (
            "Your responses fall in the mild range on the GAD-7 screening scale, "
            "suggesting occasional or mild worry and tension over the past two weeks."
        ),
        "guidance": (
            "Consider gentle grounding practices, tracking what triggers stress, and "
            "checking in with a counselor or healthcare provider if these feelings continue."
        ),
    },
    {
        "min": 10,
        "max": 14,
        "label": "Moderate anxiety",
        "explanation": (
            "Your responses fall in the moderate range on the GAD-7 screening scale, "
            "indicating anxiety symptoms that may interfere with daily routines or rest."
        ),
        "guidance": (
            "Consider speaking with a doctor, therapist, or licensed counselor to talk "
            "through your experiences and explore evidence-based support options."
        ),
    },
    {
        "min": 15,
        "max": 21,
        "label": "Severe anxiety",
        "explanation": (
            "Your responses fall in the severe range on the GAD-7 screening scale. "
            "Supportive care can make a meaningful difference."
        ),
        "guidance": (
            "We strongly encourage reaching out soon to a qualified healthcare or "
            "mental health professional, and leaning on trusted people or a confidential "
            "helpline for immediate support."
        ),
    },
]

SCREENING_DEFINITIONS: dict[str, dict[str, Any]] = {
    "phq9": {
        "type": "phq9",
        "name": "PHQ-9",
        "full_name": "Patient Health Questionnaire-9",
        "timeframe": "Over the last 2 weeks, how often have you been bothered by any of the following problems?",
        "questions": PHQ9_QUESTIONS,
        "response_options": RESPONSE_OPTIONS,
        "max_score": 27,
        "severity_bands": PHQ9_SEVERITY_BANDS,
        "citation": "Kroenke, Spitzer & Williams (2001). Public domain screening instrument.",
    },
    "gad7": {
        "type": "gad7",
        "name": "GAD-7",
        "full_name": "Generalized Anxiety Disorder-7",
        "timeframe": "Over the last 2 weeks, how often have you been bothered by the following problems?",
        "questions": GAD7_QUESTIONS,
        "response_options": RESPONSE_OPTIONS,
        "max_score": 21,
        "severity_bands": GAD7_SEVERITY_BANDS,
        "citation": "Spitzer, Kroenke, Williams & Löwe (2006). Public domain screening instrument.",
    },
}


class ScreeningServiceError(Exception):
    """Base error for screening service failures."""


class ScreeningValidationError(ScreeningServiceError):
    """Raised when screening request data fails validation."""


class ScreeningConsentRequiredError(ScreeningServiceError):
    """Raised when saving a screening without explicit user consent."""


class ScreeningNotFoundError(ScreeningServiceError):
    """Raised when a screening type or saved record ID does not exist."""


def _resolve_type(screening_type: Any) -> str:
    """Validate and normalize screening type identifier."""
    if not isinstance(screening_type, str):
        raise ScreeningValidationError("'screening_type' must be 'phq9' or 'gad7'.")
    cleaned = screening_type.strip().lower()
    if cleaned not in SCREENING_DEFINITIONS:
        raise ScreeningValidationError("'screening_type' must be 'phq9' or 'gad7'.")
    return cleaned


def _validate_answers(screening_type: str, answers: Any) -> list[int]:
    """Validate answer array length and strict integer values 0..3."""
    definition = SCREENING_DEFINITIONS[screening_type]
    expected_len = len(definition["questions"])

    if not isinstance(answers, list):
        raise ScreeningValidationError("'answers' must be a list of integers.")
    if len(answers) != expected_len:
        raise ScreeningValidationError(
            f"'{screening_type.upper()}' requires exactly {expected_len} answers."
        )

    validated: list[int] = []
    for index, value in enumerate(answers, start=1):
        if isinstance(value, bool) or not isinstance(value, int) or value not in VALID_ANSWER_VALUES:
            raise ScreeningValidationError(
                f"Answer for question {index} must be an integer between 0 and 3."
            )
        validated.append(value)

    return validated


def _find_severity_band(screening_type: str, total_score: int) -> dict[str, Any]:
    """Return the validated severity band dictionary for a total score."""
    definition = SCREENING_DEFINITIONS[screening_type]
    for band in definition["severity_bands"]:
        if band["min"] <= total_score <= band["max"]:
            return band
    raise ScreeningServiceError(
        f"Score {total_score} is outside valid range for {screening_type}."
    )


def _compute_result(screening_type: str, answers: list[int]) -> dict[str, Any]:
    """Compute score, severity, safety flag, and supportive guidance server-side."""
    definition = SCREENING_DEFINITIONS[screening_type]
    total_score = sum(answers)
    band = _find_severity_band(screening_type, total_score)

    safety_flagged = screening_type == "phq9" and answers[8] > 0
    safety_message: str | None = None
    if safety_flagged:
        safety_message = (
            "You indicated thoughts of being better off dead or of hurting yourself "
            "on question 9. You do not have to carry this alone — please consider "
            "reaching out immediately to a trusted person, a qualified healthcare "
            "professional, or a free confidential crisis helpline. An automated score "
            "alone cannot determine immediate safety; if you feel at risk right now, "
            "please contact local emergency services or a crisis line immediately."
        )

    return {
        "screening_type": screening_type,
        "name": definition["name"],
        "full_name": definition["full_name"],
        "answers": answers,
        "total_score": total_score,
        "max_score": definition["max_score"],
        "severity": band["label"],
        "explanation": band["explanation"],
        "guidance": band["guidance"],
        "safety_flagged": safety_flagged,
        "safety_message": safety_message,
        "safety_resources": SAFETY_RESOURCES,
        "disclaimer": SCREENING_DISCLAIMER,
    }


def _serialize_row(row: sqlite3.Row) -> dict[str, Any]:
    """Convert a SQLite Row into a JSON-ready screening record dictionary."""
    screening_type = row["screening_type"]
    definition = SCREENING_DEFINITIONS[screening_type]
    band = _find_severity_band(screening_type, int(row["total_score"]))
    safety_flagged = bool(row["safety_flagged"])

    return {
        "id": row["id"],
        "created_at": row["created_at"],
        "screening_type": screening_type,
        "name": definition["name"],
        "answers": json.loads(row["answers"]),
        "total_score": int(row["total_score"]),
        "max_score": int(row["max_score"]),
        "severity": row["severity"],
        "explanation": band["explanation"],
        "guidance": band["guidance"],
        "safety_flagged": safety_flagged,
        "safety_resources": SAFETY_RESOURCES if safety_flagged else [],
        "disclaimer": SCREENING_DISCLAIMER,
    }


def get_screening_definition(screening_type: str) -> dict[str, Any]:
    """Return the validated questionnaire definition for PHQ-9 or GAD-7."""
    cleaned = screening_type.strip().lower()
    if cleaned not in SCREENING_DEFINITIONS:
        raise ScreeningNotFoundError(
            f"Unknown screening type '{screening_type}'. Expected 'phq9' or 'gad7'."
        )
    return {
        **SCREENING_DEFINITIONS[cleaned],
        "disclaimer": SCREENING_DISCLAIMER,
        "safety_resources": SAFETY_RESOURCES,
    }


def score_screening(screening_type: str, payload: Any) -> dict[str, Any]:
    """Validate answers and compute screening score server-side without saving."""
    resolved_type = _resolve_type(screening_type)
    if not isinstance(payload, dict):
        raise ScreeningValidationError("Request body must be a JSON object.")

    unexpected = sorted(set(payload.keys()) - ALLOWED_SCORE_FIELDS)
    if unexpected:
        raise ScreeningValidationError(f"Unexpected field(s): {', '.join(unexpected)}.")

    if "answers" not in payload:
        raise ScreeningValidationError("'answers' is required.")

    answers = _validate_answers(resolved_type, payload["answers"])
    result = _compute_result(resolved_type, answers)
    result["persisted"] = False
    return result


def save_screening(payload: Any) -> dict[str, Any]:
    """Validate explicit consent, re-score server-side, and persist a screening."""
    if not isinstance(payload, dict):
        raise ScreeningValidationError("Request body must be a JSON object.")

    unexpected = sorted(set(payload.keys()) - ALLOWED_SAVE_FIELDS)
    if unexpected:
        raise ScreeningValidationError(f"Unexpected field(s): {', '.join(unexpected)}.")

    if "consent" not in payload:
        raise ScreeningValidationError("'consent' is required and must be a boolean.")
    consent = payload["consent"]
    if not isinstance(consent, bool):
        raise ScreeningValidationError("'consent' must be a boolean (true or false).")
    if consent is False:
        raise ScreeningConsentRequiredError(
            "Explicit user consent is required to save screening data."
        )

    if "screening_type" not in payload:
        raise ScreeningValidationError("'screening_type' is required.")
    resolved_type = _resolve_type(payload["screening_type"])

    if "answers" not in payload:
        raise ScreeningValidationError("'answers' is required.")
    answers = _validate_answers(resolved_type, payload["answers"])

    # Always compute score, severity, and safety flag server-side.
    computed = _compute_result(resolved_type, answers)
    created_at = datetime.now(timezone.utc).isoformat()
    answers_json = json.dumps(answers, separators=(",", ":"))

    student_id = resolve_current_student_id()
    conn = get_db()
    new_id = insert_screening(
        conn,
        created_at=created_at,
        screening_type=resolved_type,
        answers_json=answers_json,
        total_score=computed["total_score"],
        max_score=computed["max_score"],
        severity=computed["severity"],
        safety_flagged=computed["safety_flagged"],
        student_id=student_id,
    )
    row = fetch_screening_by_id(conn, new_id, student_id=student_id)
    if row is None:
        raise ScreeningServiceError("Failed to retrieve newly saved screening.")

    saved = _serialize_row(row)
    saved["safety_message"] = computed["safety_message"]
    return saved


def list_screenings(
    screening_type_param: str | None = None,
    limit_param: str | None = None,
) -> list[dict[str, Any]]:
    """Retrieve saved screening records with optional type and limit filters."""
    resolved_type: str | None = None
    if screening_type_param is not None and screening_type_param.strip():
        resolved_type = _resolve_type(screening_type_param)

    limit: int | None = None
    if limit_param is not None:
        try:
            limit = int(limit_param)
        except ValueError as exc:
            raise ScreeningValidationError(
                "'limit' query parameter must be an integer."
            ) from exc
        if limit < 1 or limit > MAX_LIMIT:
            raise ScreeningValidationError(
                f"'limit' query parameter must be between 1 and {MAX_LIMIT}."
            )

    student_id = resolve_current_student_id()
    conn = get_db()
    rows = fetch_screenings(
        conn, screening_type=resolved_type, limit=limit, student_id=student_id
    )
    return [_serialize_row(row) for row in rows]


def delete_screening(screening_id: int) -> None:
    """Delete a saved screening record by ID or raise ScreeningNotFoundError."""
    if screening_id < 1:
        raise ScreeningValidationError("Screening ID must be a positive integer.")

    student_id = resolve_current_student_id()
    conn = get_db()
    deleted = delete_screening_by_id(conn, screening_id, student_id=student_id)
    if not deleted:
        raise ScreeningNotFoundError(
            f"Screening with id {screening_id} was not found."
        )
