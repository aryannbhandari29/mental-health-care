"""Gemini AI mental wellness chatbot and AI privacy-preference routes."""

from __future__ import annotations

from flask import Blueprint, Response, current_app, jsonify, request

from app.services.ai_context_service import (
    PrivacyConsentError,
    PrivacyValidationError,
    build_personalized_context,
    delete_all_student_records,
    get_ai_preferences,
    get_student_record_counts,
    update_ai_preferences,
)
from app.services.chatbot_service import (
    ChatbotConfigError,
    ChatbotRateLimitError,
    ChatbotService,
    ChatbotTimeoutError,
    ChatbotUpstreamError,
    ChatbotValidationError,
)
from app.services.student_auth_service import resolve_current_student_id

chatbot_bp = Blueprint("chatbot", __name__)


def _get_chatbot_service() -> ChatbotService:
    """Retrieve or lazily construct the app-scoped ChatbotService."""
    service = current_app.extensions.get("chatbot_service")
    if service is None:
        service = ChatbotService(
            api_key=current_app.config.get("GEMINI_API_KEY"),
            model=current_app.config.get("GEMINI_MODEL", "gemini-3.5-flash-lite"),
            timeout_seconds=float(
                current_app.config.get("GEMINI_TIMEOUT_SECONDS", 25.0)
            ),
            max_message_length=int(
                current_app.config.get("CHAT_MAX_MESSAGE_LENGTH", 2000)
            ),
            max_history_messages=int(
                current_app.config.get("CHAT_MAX_HISTORY_MESSAGES", 20)
            ),
            max_total_history_chars=int(
                current_app.config.get("CHAT_MAX_TOTAL_HISTORY_CHARS", 16000)
            ),
        )
        current_app.extensions["chatbot_service"] = service
    return service


@chatbot_bp.get("/chat/status")
def chat_status() -> tuple[Response, int]:
    """Return safe chatbot configuration status (never exposes API keys)."""
    service = _get_chatbot_service()
    return jsonify(service.get_status()), 200


@chatbot_bp.get("/ai-privacy")
def get_privacy_preferences() -> tuple[Response, int]:
    """Return AI personalization toggles and safe record counts for the student."""
    student_id = resolve_current_student_id()
    prefs = get_ai_preferences(student_id)
    counts = get_student_record_counts(student_id)
    return jsonify({"preferences": prefs, "counts": counts}), 200


@chatbot_bp.put("/ai-privacy")
def set_privacy_preferences() -> tuple[Response, int]:
    """Update AI personalization sharing toggles (explicit consent required for journal)."""
    payload = request.get_json(silent=True)
    if payload is None:
        return jsonify({"error": "Bad Request", "message": "Request body must be valid JSON."}), 400

    student_id = resolve_current_student_id()
    try:
        updated = update_ai_preferences(student_id, payload)
    except PrivacyValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400
    except PrivacyConsentError as exc:
        return jsonify({"error": "Consent Required", "message": str(exc)}), 403

    counts = get_student_record_counts(student_id)
    return jsonify({"preferences": updated, "counts": counts}), 200


@chatbot_bp.delete("/my-data")
def delete_my_data() -> tuple[Response, int]:
    """Delete all saved records belonging strictly to the authenticated student."""
    student_id = resolve_current_student_id()
    deleted = delete_all_student_records(student_id)
    return jsonify({"deleted": deleted, "message": "All saved records have been deleted."}), 200


@chatbot_bp.post("/chat")
def chat() -> tuple[Response, int]:
    """Handle a personalized wellness chat turn without persisting conversation data."""
    if current_app.config.get("RATE_LIMIT_ENABLED", True):
        limiter = current_app.extensions.get("rate_limiter")
        if limiter is not None:
            client_ip = request.remote_addr or "unknown"
            allowed, retry_after = limiter.check(
                f"chat:{client_ip}",
                limit=int(current_app.config.get("CHAT_RATE_LIMIT_REQUESTS", 20)),
                window_seconds=int(
                    current_app.config.get("CHAT_RATE_LIMIT_WINDOW_SECONDS", 60)
                ),
            )
            if not allowed:
                response = jsonify(
                    {
                        "error": "Too Many Requests",
                        "message": (
                            "Too many chat requests in a short time. Please wait before "
                            "trying again. If you are in immediate crisis, please contact "
                            "local emergency services or findahelpline.com."
                        ),
                    }
                )
                response.headers["Retry-After"] = str(retry_after)
                return response, 429

    payload = request.get_json(silent=True)
    if payload is None:
        return jsonify({"error": "Bad Request", "message": "Request body must be valid JSON."}), 400

    student_id = resolve_current_student_id()
    service = _get_chatbot_service()
    try:
        result = service.generate_reply(
            payload,
            context_provider=lambda msg: build_personalized_context(student_id, msg),
        )
    except ChatbotValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400
    except ChatbotConfigError as exc:
        current_app.logger.warning("Chatbot request received while GEMINI_API_KEY is unset.")
        return jsonify({"error": "Service Unavailable", "message": str(exc)}), 503
    except ChatbotRateLimitError as exc:
        current_app.logger.warning("Gemini API rate limit encountered.")
        return jsonify({"error": "Too Many Requests", "message": str(exc)}), 429
    except ChatbotTimeoutError as exc:
        current_app.logger.warning("Gemini API request timed out.")
        return jsonify({"error": "Gateway Timeout", "message": str(exc)}), 504
    except ChatbotUpstreamError as exc:
        current_app.logger.error("Gemini API error during chat request.")
        return jsonify({"error": "Bad Gateway", "message": str(exc)}), 502

    return jsonify(result), 200
