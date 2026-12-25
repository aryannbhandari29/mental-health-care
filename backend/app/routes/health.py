"""Health check routes for the Mental Health Care API."""

from flask import Blueprint, Response, current_app, jsonify

health_bp = Blueprint("health", __name__)


@health_bp.get("/health")
def health_check() -> tuple[Response, int]:
    """Return basic service status and metadata."""
    payload = {
        "status": "ok",
        "service": current_app.config["SERVICE_NAME"],
        "version": current_app.config["SERVICE_VERSION"],
    }
    return jsonify(payload), 200
