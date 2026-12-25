"""Personal wellness routes: mood tracking, private journal, breathing, and summary."""

from __future__ import annotations

import sqlite3

from flask import Blueprint, Response, current_app, jsonify, request

from app.services.wellness_service import (
    ALLOWED_EMOTIONS,
    WellnessConsentRequiredError,
    WellnessNotFoundError,
    WellnessValidationError,
    delete_breathing_session,
    delete_journal_entry,
    delete_mood_entry,
    edit_journal_entry,
    get_wellness_summary,
    list_breathing_sessions,
    list_journal_entries,
    list_mood_entries,
    save_breathing_session,
    save_journal_entry,
    save_mood_entry,
)

wellness_bp = Blueprint("wellness", __name__)


def _json_or_400():
    payload = request.get_json(silent=True)
    if payload is None:
        return None, (
            jsonify({"error": "Bad Request", "message": "Request body must be valid JSON."}),
            400,
        )
    return payload, None


def _db_error_response(context: str) -> tuple[Response, int]:
    current_app.logger.error("Database error during %s.", context)
    return (
        jsonify({"error": "Internal Server Error", "message": "A database error occurred."}),
        500,
    )


# ---------------------------------------------------------------------------
# Metadata & Summary
# ---------------------------------------------------------------------------
@wellness_bp.get("/wellness/emotions")
def get_emotions() -> tuple[Response, int]:
    """Return allowed emotion tags shared with the frontend."""
    return jsonify({"emotions": list(ALLOWED_EMOTIONS)}), 200


@wellness_bp.get("/wellness/summary")
def wellness_summary() -> tuple[Response, int]:
    """Return weekly wellness dashboard summary metrics."""
    try:
        summary = get_wellness_summary()
    except sqlite3.Error:
        return _db_error_response("wellness summary")
    return jsonify(summary), 200


# ---------------------------------------------------------------------------
# Mood Tracker Endpoints
# ---------------------------------------------------------------------------
@wellness_bp.post("/moods")
def create_mood() -> tuple[Response, int]:
    payload, err = _json_or_400()
    if err:
        return err
    try:
        saved = save_mood_entry(payload)
    except WellnessValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400
    except WellnessConsentRequiredError as exc:
        return jsonify({"error": "Forbidden", "message": str(exc)}), 403
    except sqlite3.Error:
        return _db_error_response("saving mood entry")
    return jsonify(saved), 201


@wellness_bp.get("/moods")
def get_moods() -> tuple[Response, int]:
    try:
        data = list_mood_entries(request.args.get("range"))
    except WellnessValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400
    except sqlite3.Error:
        return _db_error_response("listing mood entries")
    return jsonify(data), 200


@wellness_bp.delete("/moods/<int:entry_id>")
def remove_mood(entry_id: int) -> tuple[Response, int]:
    try:
        delete_mood_entry(entry_id)
    except WellnessValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400
    except WellnessNotFoundError as exc:
        return jsonify({"error": "Not Found", "message": str(exc)}), 404
    except sqlite3.Error:
        return _db_error_response("deleting mood entry")
    return jsonify({"deleted": True, "id": entry_id}), 200


# ---------------------------------------------------------------------------
# Private Journal Endpoints (never forwarded to Gemini)
# ---------------------------------------------------------------------------
@wellness_bp.post("/journal")
def create_journal() -> tuple[Response, int]:
    payload, err = _json_or_400()
    if err:
        return err
    try:
        saved = save_journal_entry(payload)
    except WellnessValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400
    except WellnessConsentRequiredError as exc:
        return jsonify({"error": "Forbidden", "message": str(exc)}), 403
    except sqlite3.Error:
        return _db_error_response("saving journal entry")
    return jsonify(saved), 201


@wellness_bp.get("/journal")
def get_journal() -> tuple[Response, int]:
    try:
        data = list_journal_entries(
            search_param=request.args.get("search"),
            emotion_param=request.args.get("emotion"),
            limit_param=request.args.get("limit"),
        )
    except WellnessValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400
    except sqlite3.Error:
        return _db_error_response("listing journal entries")
    return jsonify(data), 200


@wellness_bp.put("/journal/<int:entry_id>")
def update_journal(entry_id: int) -> tuple[Response, int]:
    payload, err = _json_or_400()
    if err:
        return err
    try:
        updated = edit_journal_entry(entry_id, payload)
    except WellnessValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400
    except WellnessConsentRequiredError as exc:
        return jsonify({"error": "Forbidden", "message": str(exc)}), 403
    except WellnessNotFoundError as exc:
        return jsonify({"error": "Not Found", "message": str(exc)}), 404
    except sqlite3.Error:
        return _db_error_response("updating journal entry")
    return jsonify(updated), 200


@wellness_bp.delete("/journal/<int:entry_id>")
def remove_journal(entry_id: int) -> tuple[Response, int]:
    try:
        delete_journal_entry(entry_id)
    except WellnessValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400
    except WellnessNotFoundError as exc:
        return jsonify({"error": "Not Found", "message": str(exc)}), 404
    except sqlite3.Error:
        return _db_error_response("deleting journal entry")
    return jsonify({"deleted": True, "id": entry_id}), 200


# ---------------------------------------------------------------------------
# Breathing Sessions Endpoints
# ---------------------------------------------------------------------------
@wellness_bp.post("/breathing")
def create_breathing() -> tuple[Response, int]:
    payload, err = _json_or_400()
    if err:
        return err
    try:
        saved = save_breathing_session(payload)
    except WellnessValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400
    except WellnessConsentRequiredError as exc:
        return jsonify({"error": "Forbidden", "message": str(exc)}), 403
    except sqlite3.Error:
        return _db_error_response("saving breathing session")
    return jsonify(saved), 201


@wellness_bp.get("/breathing")
def get_breathing() -> tuple[Response, int]:
    try:
        data = list_breathing_sessions(request.args.get("limit"))
    except WellnessValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400
    except sqlite3.Error:
        return _db_error_response("listing breathing sessions")
    return jsonify(data), 200


@wellness_bp.delete("/breathing/<int:session_id>")
def remove_breathing(session_id: int) -> tuple[Response, int]:
    try:
        delete_breathing_session(session_id)
    except WellnessValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400
    except WellnessNotFoundError as exc:
        return jsonify({"error": "Not Found", "message": str(exc)}), 404
    except sqlite3.Error:
        return _db_error_response("deleting breathing session")
    return jsonify({"deleted": True, "id": session_id}), 200
