"""Assessment persistence routes for the Mental Health Care API."""

from __future__ import annotations

import sqlite3

from flask import Blueprint, Response, current_app, jsonify, request

from app.services.assessment_service import (
    AssessmentNotFoundError,
    ConsentRequiredError,
    ValidationError,
    delete_assessment,
    list_assessments,
    save_assessment,
)

assessments_bp = Blueprint("assessments", __name__)


@assessments_bp.post("/assessments")
def create_assessment() -> tuple[Response, int]:
    """Persist an assessment record only after explicit user consent."""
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
        saved = save_assessment(payload)
    except ValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400
    except ConsentRequiredError as exc:
        return jsonify({"error": "Forbidden", "message": str(exc)}), 403
    except sqlite3.Error as exc:
        current_app.logger.error(
            "Database error while saving assessment (%s).",
            type(exc).__name__,
        )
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


@assessments_bp.get("/assessments")
def get_assessments() -> tuple[Response, int]:
    """Retrieve saved assessments ordered from newest to oldest."""
    limit_param = request.args.get("limit")
    try:
        records = list_assessments(limit_param=limit_param)
    except ValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400
    except sqlite3.Error as exc:
        current_app.logger.error(
            "Database error while listing assessments (%s).",
            type(exc).__name__,
        )
        return (
            jsonify(
                {
                    "error": "Internal Server Error",
                    "message": "A database error occurred.",
                }
            ),
            500,
        )

    return jsonify({"assessments": records, "count": len(records)}), 200


@assessments_bp.delete("/assessments/<int:assessment_id>")
def remove_assessment(assessment_id: int) -> tuple[Response, int]:
    """Delete an individual saved assessment by ID."""
    try:
        delete_assessment(assessment_id)
    except ValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400
    except AssessmentNotFoundError as exc:
        return jsonify({"error": "Not Found", "message": str(exc)}), 404
    except sqlite3.Error as exc:
        current_app.logger.error(
            "Database error while deleting assessment (%s).",
            type(exc).__name__,
        )
        return (
            jsonify(
                {
                    "error": "Internal Server Error",
                    "message": "A database error occurred.",
                }
            ),
            500,
        )

    return jsonify({"deleted": True, "id": assessment_id}), 200
