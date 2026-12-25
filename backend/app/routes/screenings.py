"""PHQ-9 and GAD-7 screening routes for the Mental Health Care API."""

from __future__ import annotations

import sqlite3

from flask import Blueprint, Response, current_app, jsonify, request

from app.services.screening_service import (
    ScreeningConsentRequiredError,
    ScreeningNotFoundError,
    ScreeningValidationError,
    delete_screening,
    get_screening_definition,
    list_screenings,
    save_screening,
    score_screening,
)

screenings_bp = Blueprint("screenings", __name__)


@screenings_bp.get("/screenings/questions/<string:screening_type>")
def get_questions(screening_type: str) -> tuple[Response, int]:
    """Return validated questionnaire wording, options, and severity ranges."""
    try:
        definition = get_screening_definition(screening_type)
    except ScreeningNotFoundError as exc:
        return jsonify({"error": "Not Found", "message": str(exc)}), 404

    return jsonify(definition), 200


@screenings_bp.post("/screenings/phq9/score")
def score_phq9() -> tuple[Response, int]:
    """Validate and score PHQ-9 responses server-side without saving."""
    payload = request.get_json(silent=True)
    if payload is None:
        return (
            jsonify(
                {
                    "error": "Bad Request",
                    "message": "Request body must be valid JSON.",
                }
            ),
            400,
        )

    try:
        result = score_screening("phq9", payload)
    except ScreeningValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400

    return jsonify(result), 200


@screenings_bp.post("/screenings/gad7/score")
def score_gad7() -> tuple[Response, int]:
    """Validate and score GAD-7 responses server-side without saving."""
    payload = request.get_json(silent=True)
    if payload is None:
        return (
            jsonify(
                {
                    "error": "Bad Request",
                    "message": "Request body must be valid JSON.",
                }
            ),
            400,
        )

    try:
        result = score_screening("gad7", payload)
    except ScreeningValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400

    return jsonify(result), 200


@screenings_bp.post("/screenings")
def create_screening() -> tuple[Response, int]:
    """Persist a PHQ-9 or GAD-7 screening only after explicit user consent."""
    payload = request.get_json(silent=True)
    if payload is None:
        return (
            jsonify(
                {
                    "error": "Bad Request",
                    "message": "Request body must be valid JSON.",
                }
            ),
            400,
        )

    try:
        saved = save_screening(payload)
    except ScreeningValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400
    except ScreeningConsentRequiredError as exc:
        return jsonify({"error": "Forbidden", "message": str(exc)}), 403
    except sqlite3.Error:
        current_app.logger.error("Database error while saving screening record.")
        return (
            jsonify(
                {
                    "error": "Internal Server Error",
                    "message": "A database error occurred.",
                }
            ),
            500,
        )

    return jsonify(saved), 201


@screenings_bp.get("/screenings")
def get_screenings() -> tuple[Response, int]:
    """Retrieve saved screening records ordered newest first."""
    screening_type = request.args.get("type")
    limit_param = request.args.get("limit")

    try:
        records = list_screenings(
            screening_type_param=screening_type,
            limit_param=limit_param,
        )
    except ScreeningValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400
    except sqlite3.Error:
        current_app.logger.error("Database error while listing screening records.")
        return (
            jsonify(
                {
                    "error": "Internal Server Error",
                    "message": "A database error occurred.",
                }
            ),
            500,
        )

    return jsonify({"screenings": records, "count": len(records)}), 200


@screenings_bp.delete("/screenings/<int:screening_id>")
def remove_screening(screening_id: int) -> tuple[Response, int]:
    """Delete an individual saved screening record by ID."""
    try:
        delete_screening(screening_id)
    except ScreeningValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400
    except ScreeningNotFoundError as exc:
        return jsonify({"error": "Not Found", "message": str(exc)}), 404
    except sqlite3.Error:
        current_app.logger.error("Database error while deleting screening record.")
        return (
            jsonify(
                {
                    "error": "Internal Server Error",
                    "message": "A database error occurred.",
                }
            ),
            500,
        )

    return jsonify({"deleted": True, "id": screening_id}), 200
