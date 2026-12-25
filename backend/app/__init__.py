"""Flask application factory for the Mental Health Care API."""

from __future__ import annotations

import logging

from flask import Flask, Response, jsonify, request
from flask_cors import CORS
from werkzeug.exceptions import HTTPException

from app.config import Config, get_config
from app.database import init_app as init_db_app
from app.database import init_db
from app.routes import register_blueprints
from app.services.student_auth_service import AuthUnauthorizedError
from app.utils import SlidingWindowRateLimiter


def _register_error_handlers(app: Flask) -> None:
    """Register standardized JSON error handlers."""

    @app.errorhandler(AuthUnauthorizedError)
    def handle_auth_error(error: AuthUnauthorizedError) -> tuple[Response, int]:
        return jsonify({"error": "Unauthorized", "message": str(error)}), 401

    @app.errorhandler(HTTPException)
    def handle_http_exception(error: HTTPException) -> tuple[Response, int]:
        payload = {
            "error": error.name,
            "message": error.description,
        }
        return jsonify(payload), error.code or 500

    @app.errorhandler(Exception)
    def handle_unexpected_exception(error: Exception) -> tuple[Response, int]:
        # Log only the exception type to avoid leaking sensitive payloads or paths.
        app.logger.error("Unhandled application error (%s).", type(error).__name__)
        payload = {
            "error": "Internal Server Error",
            "message": "An unexpected error occurred.",
        }
        return jsonify(payload), 500


def _register_security_headers(app: Flask) -> None:
    """Attach baseline HTTP security headers to every response."""

    @app.after_request
    def apply_security_headers(response: Response) -> Response:
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "no-referrer")
        response.headers.setdefault(
            "Permissions-Policy",
            "camera=(), microphone=(), geolocation=()",
        )
        response.headers.setdefault(
            "Content-Security-Policy",
            "default-src 'none'; frame-ancestors 'none'",
        )
        if request.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store, max-age=0"
            response.headers["Pragma"] = "no-cache"
        return response


def create_app(config_object: type[Config] | str | None = None) -> Flask:
    """Create, configure, and return a Flask application instance."""
    app = Flask(__name__)

    if isinstance(config_object, str) or config_object is None:
        resolved_config = get_config(config_object)
    else:
        resolved_config = config_object

    app.config.from_object(resolved_config)
    app.json.sort_keys = False

    if not app.testing and not app.logger.handlers:
        logging.basicConfig(level=logging.INFO)

    if any(origin.strip() == "*" for origin in app.config.get("CORS_ORIGINS", [])):
        raise ValueError("Wildcard CORS origin '*' is not permitted.")

    CORS(
        app,
        resources={
            r"/api/*": {
                "origins": app.config["CORS_ORIGINS"],
                "methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
                "allow_headers": ["Content-Type", "Accept", "Authorization"],
            }
        },
        supports_credentials=False,
    )

    app.extensions["rate_limiter"] = SlidingWindowRateLimiter()

    init_db_app(app)
    init_db(app)

    register_blueprints(app)
    _register_security_headers(app)
    _register_error_handlers(app)

    return app
