"""Gemini AI mental wellness chatbot routes for the Mental Health Care API."""

from __future__ import annotations

from flask import Blueprint, Response, current_app, jsonify, request

from app.services.chatbot_service import (
    ChatbotConfigError,
    ChatbotRateLimitError,
    ChatbotService,
    ChatbotTimeoutError,
    ChatbotUpstreamError,
    ChatbotValidationError,
)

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


@chatbot_bp.post("/chat")
def chat() -> tuple[Response, int]:
    """Handle a wellness chat turn without persisting conversation data."""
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
        return (
            jsonify(
                {
                    "error": "Bad Request",
                    "message": "Request body must be valid JSON.",
                }
            ),
            400,
        )

    service = _get_chatbot_service()
    try:
        result = service.generate_reply(payload)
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
