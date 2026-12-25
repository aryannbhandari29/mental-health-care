"""Prediction routes for the Mental Health Care API."""

from __future__ import annotations

from flask import Blueprint, Response, current_app, jsonify, request

from app.services.prediction_service import (
    ModelNotAvailableError,
    PredictionService,
    PredictionValidationError,
)

predictions_bp = Blueprint("predictions", __name__)


def _get_prediction_service() -> PredictionService:
    """Retrieve or lazily create the app-scoped PredictionService."""
    service = current_app.extensions.get("prediction_service")
    if service is None:
        service = PredictionService(
            model_path=current_app.config["MODEL_PATH"],
            metadata_path=current_app.config["MODEL_METADATA_PATH"],
        )
        current_app.extensions["prediction_service"] = service
    return service


@predictions_bp.post("/predict")
def predict() -> tuple[Response, int]:
    """Generate an informational ML estimate without persisting to SQLite."""
    if current_app.config.get("RATE_LIMIT_ENABLED", True):
        limiter = current_app.extensions.get("rate_limiter")
        if limiter is not None:
            client_ip = request.remote_addr or "unknown"
            allowed, retry_after = limiter.check(
                f"predict:{client_ip}",
                limit=int(current_app.config.get("PREDICT_RATE_LIMIT_REQUESTS", 30)),
                window_seconds=int(
                    current_app.config.get("PREDICT_RATE_LIMIT_WINDOW_SECONDS", 60)
                ),
            )
            if not allowed:
                response = jsonify(
                    {
                        "error": "Too Many Requests",
                        "message": "Too many prediction requests. Please wait a moment and try again.",
                    }
                )
                response.headers["Retry-After"] = str(retry_after)
                return response, 429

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

    service = _get_prediction_service()
    try:
        result = service.predict(payload)
    except PredictionValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400
    except ModelNotAvailableError as exc:
        current_app.logger.error("Prediction model unavailable: %s", exc)
        return jsonify({"error": "Service Unavailable", "message": str(exc)}), 503
    except Exception as exc:  # pragma: no cover - defensive runtime guard
        current_app.logger.exception("Unexpected error during prediction: %s", exc)
        return (
            jsonify(
                {
                    "error": "Internal Server Error",
                    "message": "An unexpected error occurred while generating the prediction.",
                }
            ),
            500,
        )

    return jsonify(result), 200
