"""Validation, consent checks, analytics, and persistence for personal wellness features."""

from __future__ import annotations

import json
import sqlite3
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from typing import Any

from app.database import get_db
from app.database.wellness_repository import (
    delete_breathing_session_by_id,
    delete_journal_entry_by_id,
    delete_mood_entry_by_id,
    fetch_breathing_session_by_id,
    fetch_breathing_sessions,
    fetch_journal_entries,
    fetch_journal_entry_by_id,
    fetch_mood_entries,
    fetch_mood_entry_by_id,
    insert_breathing_session,
    insert_journal_entry,
    insert_mood_entry,
    update_journal_entry_by_id,
)
from app.services.student_auth_service import resolve_current_student_id

ALLOWED_EMOTIONS: tuple[str, ...] = (
    "calm",
    "happy",
    "grateful",
    "energized",
    "hopeful",
    "neutral",
    "tired",
    "stressed",
    "anxious",
    "sad",
    "overwhelmed",
    "irritable",
)
ALLOWED_EMOTIONS_SET = frozenset(ALLOWED_EMOTIONS)

ALLOWED_BREATHING_TYPES = frozenset({"box", "4-7-8", "deep"})
ALLOWED_MOOD_FIELDS = frozenset({"consent", "entry_date", "mood_score", "emotions", "note"})
ALLOWED_JOURNAL_FIELDS = frozenset({"consent", "title", "content", "emotions"})
ALLOWED_BREATHING_FIELDS = frozenset(
    {"consent", "exercise_type", "duration_seconds", "cycles_completed"}
)

MAX_NOTE_LENGTH = 1000
MAX_JOURNAL_TITLE_LENGTH = 150
MAX_JOURNAL_CONTENT_LENGTH = 10000
MAX_SEARCH_LENGTH = 120
MAX_LIMIT = 200


class WellnessServiceError(Exception):
    """Base error for wellness service failures."""


class WellnessValidationError(WellnessServiceError):
    """Raised when wellness request payload fails validation."""


class WellnessConsentRequiredError(WellnessServiceError):
    """Raised when saving wellness data without explicit user consent."""


class WellnessNotFoundError(WellnessServiceError):
    """Raised when a requested wellness record does not exist."""


def _require_consent(payload: dict[str, Any]) -> None:
    if "consent" not in payload:
        raise WellnessValidationError("'consent' is required and must be a boolean.")
    consent = payload["consent"]
    if not isinstance(consent, bool):
        raise WellnessValidationError("'consent' must be a boolean (true or false).")
    if consent is False:
        raise WellnessConsentRequiredError(
            "Explicit user consent is required to save personal wellness data."
        )


def _check_allowed_fields(payload: Any, allowed: frozenset[str]) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise WellnessValidationError("Request body must be a JSON object.")
    unexpected = sorted(set(payload.keys()) - allowed)
    if unexpected:
        raise WellnessValidationError(f"Unexpected field(s): {', '.join(unexpected)}.")
    return payload


def _validate_emotions(value: Any, *, required: bool = False) -> list[str]:
    if value is None:
        if required:
            raise WellnessValidationError("'emotions' is required.")
        return []
    if not isinstance(value, list):
        raise WellnessValidationError("'emotions' must be a list of emotion tags.")

    cleaned: list[str] = []
    seen: set[str] = set()
    for item in value:
        if not isinstance(item, str):
            raise WellnessValidationError("Each emotion tag must be a string.")
        tag = item.strip().lower()
        if tag not in ALLOWED_EMOTIONS_SET:
            raise WellnessValidationError(f"Invalid emotion tag '{tag}'.")
        if tag not in seen:
            seen.add(tag)
            cleaned.append(tag)

    if required and not cleaned:
        raise WellnessValidationError("Select at least one emotion tag.")
    return cleaned


def _validate_entry_date(value: Any) -> str:
    if value is None:
        return datetime.now(timezone.utc).date().isoformat()
    if not isinstance(value, str):
        raise WellnessValidationError("'entry_date' must be a YYYY-MM-DD string.")
    cleaned = value.strip()
    try:
        parsed = date.fromisoformat(cleaned)
    except ValueError as exc:
        raise WellnessValidationError("'entry_date' must be a valid YYYY-MM-DD date.") from exc
    return parsed.isoformat()


def _validate_limit(limit_param: str | None) -> int | None:
    if limit_param is None or not limit_param.strip():
        return None
    try:
        limit = int(limit_param)
    except ValueError as exc:
        raise WellnessValidationError("'limit' query parameter must be an integer.") from exc
    if limit < 1 or limit > MAX_LIMIT:
        raise WellnessValidationError(f"'limit' query parameter must be between 1 and {MAX_LIMIT}.")
    return limit


def _validate_positive_id(record_id: int) -> None:
    if record_id < 1:
        raise WellnessValidationError("Record ID must be a positive integer.")


def _serialize_mood(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "created_at": row["created_at"],
        "entry_date": row["entry_date"],
        "mood_score": int(row["mood_score"]),
        "emotions": json.loads(row["emotions"]),
        "note": row["note"],
    }


def _serialize_journal(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "title": row["title"],
        "content": row["content"],
        "emotions": json.loads(row["emotions"]),
    }


def _serialize_breathing(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "created_at": row["created_at"],
        "exercise_type": row["exercise_type"],
        "duration_seconds": int(row["duration_seconds"]),
        "cycles_completed": int(row["cycles_completed"]),
    }


def _compute_mood_stats(entries: list[dict[str, Any]]) -> dict[str, Any]:
    if not entries:
        return {
            "count": 0,
            "average": None,
            "min": None,
            "max": None,
            "trend": "insufficient_data",
            "top_emotions": [],
        }

    scores = [item["mood_score"] for item in entries]
    emotion_counter: Counter[str] = Counter()
    for item in entries:
        emotion_counter.update(item["emotions"])

    # Compute trend chronologically (oldest half vs newest half)
    trend = "insufficient_data"
    if len(entries) >= 2:
        chronological = sorted(entries, key=lambda x: (x["entry_date"], x["id"]))
        mid = len(chronological) // 2
        older_avg = sum(e["mood_score"] for e in chronological[:mid]) / max(1, mid)
        newer_avg = sum(e["mood_score"] for e in chronological[mid:]) / max(
            1, len(chronological) - mid
        )
        diff = newer_avg - older_avg
        if diff >= 0.4:
            trend = "improving"
        elif diff <= -0.4:
            trend = "declining"
        else:
            trend = "steady"

    return {
        "count": len(entries),
        "average": round(sum(scores) / len(scores), 2),
        "min": min(scores),
        "max": max(scores),
        "trend": trend,
        "top_emotions": [
            {"emotion": tag, "count": count}
            for tag, count in emotion_counter.most_common(5)
        ],
    }


# ---------------------------------------------------------------------------
# Mood Tracker operations
# ---------------------------------------------------------------------------
def save_mood_entry(payload: Any) -> dict[str, Any]:
    data = _check_allowed_fields(payload, ALLOWED_MOOD_FIELDS)
    _require_consent(data)

    mood_score = data.get("mood_score")
    if isinstance(mood_score, bool) or not isinstance(mood_score, int) or not (1 <= mood_score <= 10):
        raise WellnessValidationError("'mood_score' must be an integer between 1 and 10.")

    entry_date = _validate_entry_date(data.get("entry_date"))
    emotions = _validate_emotions(data.get("emotions"), required=True)

    raw_note = data.get("note", "")
    if raw_note is None:
        raw_note = ""
    if not isinstance(raw_note, str):
        raise WellnessValidationError("'note' must be a string.")
    note = raw_note.strip()
    if len(note) > MAX_NOTE_LENGTH:
        raise WellnessValidationError(f"'note' must be at most {MAX_NOTE_LENGTH} characters.")

    created_at = datetime.now(timezone.utc).isoformat()
    student_id = resolve_current_student_id()
    conn = get_db()
    new_id = insert_mood_entry(
        conn,
        created_at=created_at,
        entry_date=entry_date,
        mood_score=mood_score,
        emotions_json=json.dumps(emotions, separators=(",", ":")),
        note=note,
        student_id=student_id,
    )
    row = fetch_mood_entry_by_id(conn, new_id, student_id=student_id)
    if row is None:
        raise WellnessServiceError("Failed to retrieve saved mood entry.")
    return _serialize_mood(row)


def list_mood_entries(range_param: str | None = None) -> dict[str, Any]:
    today = datetime.now(timezone.utc).date()
    range_key = (range_param or "week").strip().lower()
    if range_key == "week":
        since_date = (today - timedelta(days=6)).isoformat()
    elif range_key == "month":
        since_date = (today - timedelta(days=29)).isoformat()
    elif range_key == "all":
        since_date = None
    else:
        raise WellnessValidationError("'range' must be 'week', 'month', or 'all'.")

    student_id = resolve_current_student_id()
    conn = get_db()
    rows = fetch_mood_entries(conn, since_date=since_date, student_id=student_id)
    entries = [_serialize_mood(row) for row in rows]
    stats = _compute_mood_stats(entries)
    return {
        "range": range_key,
        "moods": entries,
        "count": len(entries),
        "stats": stats,
    }


def delete_mood_entry(entry_id: int) -> None:
    _validate_positive_id(entry_id)
    student_id = resolve_current_student_id()
    conn = get_db()
    if not delete_mood_entry_by_id(conn, entry_id, student_id=student_id):
        raise WellnessNotFoundError(f"Mood entry with id {entry_id} was not found.")


# ---------------------------------------------------------------------------
# Private Journal operations
# ---------------------------------------------------------------------------
def _validate_journal_fields(data: dict[str, Any]) -> tuple[str, str, list[str]]:
    raw_title = data.get("title")
    if not isinstance(raw_title, str) or not raw_title.strip():
        raise WellnessValidationError("'title' is required and must not be empty.")
    title = raw_title.strip()
    if len(title) > MAX_JOURNAL_TITLE_LENGTH:
        raise WellnessValidationError(
            f"'title' must be at most {MAX_JOURNAL_TITLE_LENGTH} characters."
        )

    raw_content = data.get("content")
    if not isinstance(raw_content, str) or not raw_content.strip():
        raise WellnessValidationError("'content' is required and must not be empty.")
    content = raw_content.strip()
    if len(content) > MAX_JOURNAL_CONTENT_LENGTH:
        raise WellnessValidationError(
            f"'content' must be at most {MAX_JOURNAL_CONTENT_LENGTH} characters."
        )

    emotions = _validate_emotions(data.get("emotions"), required=False)
    return title, content, emotions


def save_journal_entry(payload: Any) -> dict[str, Any]:
    data = _check_allowed_fields(payload, ALLOWED_JOURNAL_FIELDS)
    _require_consent(data)
    title, content, emotions = _validate_journal_fields(data)

    now = datetime.now(timezone.utc).isoformat()
    student_id = resolve_current_student_id()
    conn = get_db()
    new_id = insert_journal_entry(
        conn,
        created_at=now,
        updated_at=now,
        title=title,
        content=content,
        emotions_json=json.dumps(emotions, separators=(",", ":")),
        student_id=student_id,
    )
    row = fetch_journal_entry_by_id(conn, new_id, student_id=student_id)
    if row is None:
        raise WellnessServiceError("Failed to retrieve saved journal entry.")
    return _serialize_journal(row)


def edit_journal_entry(entry_id: int, payload: Any) -> dict[str, Any]:
    _validate_positive_id(entry_id)
    data = _check_allowed_fields(payload, ALLOWED_JOURNAL_FIELDS)
    _require_consent(data)
    title, content, emotions = _validate_journal_fields(data)

    now = datetime.now(timezone.utc).isoformat()
    student_id = resolve_current_student_id()
    conn = get_db()
    updated = update_journal_entry_by_id(
        conn,
        entry_id,
        updated_at=now,
        title=title,
        content=content,
        emotions_json=json.dumps(emotions, separators=(",", ":")),
        student_id=student_id,
    )
    if not updated:
        raise WellnessNotFoundError(f"Journal entry with id {entry_id} was not found.")
    row = fetch_journal_entry_by_id(conn, entry_id, student_id=student_id)
    if row is None:
        raise WellnessServiceError("Failed to retrieve updated journal entry.")
    return _serialize_journal(row)


def list_journal_entries(
    *,
    search_param: str | None = None,
    emotion_param: str | None = None,
    limit_param: str | None = None,
) -> dict[str, Any]:
    search: str | None = None
    if search_param is not None and search_param.strip():
        search = search_param.strip()
        if len(search) > MAX_SEARCH_LENGTH:
            raise WellnessValidationError(
                f"'search' must be at most {MAX_SEARCH_LENGTH} characters."
            )

    emotion: str | None = None
    if emotion_param is not None and emotion_param.strip():
        tag = emotion_param.strip().lower()
        if tag not in ALLOWED_EMOTIONS_SET:
            raise WellnessValidationError(f"Invalid emotion filter '{tag}'.")
        emotion = tag

    limit = _validate_limit(limit_param)
    student_id = resolve_current_student_id()
    conn = get_db()
    rows = fetch_journal_entries(
        conn, search=search, emotion=emotion, limit=limit, student_id=student_id
    )
    entries = [_serialize_journal(row) for row in rows]
    return {"entries": entries, "count": len(entries)}


def delete_journal_entry(entry_id: int) -> None:
    _validate_positive_id(entry_id)
    student_id = resolve_current_student_id()
    conn = get_db()
    if not delete_journal_entry_by_id(conn, entry_id, student_id=student_id):
        raise WellnessNotFoundError(f"Journal entry with id {entry_id} was not found.")


# ---------------------------------------------------------------------------
# Breathing Sessions operations
# ---------------------------------------------------------------------------
def save_breathing_session(payload: Any) -> dict[str, Any]:
    data = _check_allowed_fields(payload, ALLOWED_BREATHING_FIELDS)
    _require_consent(data)

    exercise_type = data.get("exercise_type")
    if not isinstance(exercise_type, str) or exercise_type.strip().lower() not in ALLOWED_BREATHING_TYPES:
        raise WellnessValidationError("'exercise_type' must be 'box', '4-7-8', or 'deep'.")
    cleaned_type = exercise_type.strip().lower()

    duration = data.get("duration_seconds")
    if isinstance(duration, bool) or not isinstance(duration, int) or not (10 <= duration <= 3600):
        raise WellnessValidationError(
            "'duration_seconds' must be an integer between 10 and 3600."
        )

    cycles = data.get("cycles_completed")
    if isinstance(cycles, bool) or not isinstance(cycles, int) or not (1 <= cycles <= 100):
        raise WellnessValidationError(
            "'cycles_completed' must be an integer between 1 and 100."
        )

    created_at = datetime.now(timezone.utc).isoformat()
    student_id = resolve_current_student_id()
    conn = get_db()
    new_id = insert_breathing_session(
        conn,
        created_at=created_at,
        exercise_type=cleaned_type,
        duration_seconds=duration,
        cycles_completed=cycles,
        student_id=student_id,
    )
    row = fetch_breathing_session_by_id(conn, new_id, student_id=student_id)
    if row is None:
        raise WellnessServiceError("Failed to retrieve saved breathing session.")
    return _serialize_breathing(row)


def list_breathing_sessions(limit_param: str | None = None) -> dict[str, Any]:
    limit = _validate_limit(limit_param)
    student_id = resolve_current_student_id()
    conn = get_db()
    rows = fetch_breathing_sessions(conn, limit=limit, student_id=student_id)
    sessions = [_serialize_breathing(row) for row in rows]
    total_seconds = sum(s["duration_seconds"] for s in sessions)
    total_cycles = sum(s["cycles_completed"] for s in sessions)
    return {
        "sessions": sessions,
        "count": len(sessions),
        "total_seconds": total_seconds,
        "total_cycles": total_cycles,
    }


def delete_breathing_session(session_id: int) -> None:
    _validate_positive_id(session_id)
    student_id = resolve_current_student_id()
    conn = get_db()
    if not delete_breathing_session_by_id(conn, session_id, student_id=student_id):
        raise WellnessNotFoundError(f"Breathing session with id {session_id} was not found.")


# ---------------------------------------------------------------------------
# Wellness Dashboard Summary
# ---------------------------------------------------------------------------
def get_wellness_summary() -> dict[str, Any]:
    today = datetime.now(timezone.utc).date()
    week_start_date = (today - timedelta(days=6)).isoformat()
    week_start_iso = f"{week_start_date}T00:00:00"

    student_id = resolve_current_student_id()
    conn = get_db()
    all_moods = [_serialize_mood(r) for r in fetch_mood_entries(conn, student_id=student_id)]
    weekly_moods = [m for m in all_moods if m["entry_date"] >= week_start_date]
    weekly_stats = _compute_mood_stats(weekly_moods)

    all_journal = fetch_journal_entries(conn, student_id=student_id)
    journal_this_week = sum(1 for r in all_journal if str(r["created_at"]) >= week_start_iso)

    all_breathing = [_serialize_breathing(r) for r in fetch_breathing_sessions(conn, student_id=student_id)]
    breathing_this_week = [s for s in all_breathing if s["created_at"] >= week_start_iso]
    breathing_seconds_week = sum(s["duration_seconds"] for s in breathing_this_week)

    # Aggregate daily averages across last 7 days for compact dashboard chart
    daily_buckets: dict[str, list[int]] = {}
    for m in weekly_moods:
        daily_buckets.setdefault(m["entry_date"], []).append(m["mood_score"])

    mood_series_7d = [
        {
            "date": day,
            "average": round(sum(scores) / len(scores), 2),
            "count": len(scores),
        }
        for day, scores in sorted(daily_buckets.items())
    ]

    return {
        "latest_mood": all_moods[0] if all_moods else None,
        "weekly_mood_average": weekly_stats["average"],
        "weekly_mood_count": weekly_stats["count"],
        "mood_trend": weekly_stats["trend"],
        "top_emotions_week": weekly_stats["top_emotions"],
        "mood_series_7d": mood_series_7d,
        "journal_total": len(all_journal),
        "journal_this_week": journal_this_week,
        "breathing_sessions_total": len(all_breathing),
        "breathing_sessions_this_week": len(breathing_this_week),
        "breathing_minutes_this_week": round(breathing_seconds_week / 60, 1),
    }
