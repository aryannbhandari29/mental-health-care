"""Route blueprint registration for the Mental Health Care API."""

from flask import Flask

from app.routes.assessments import assessments_bp
from app.routes.auth import auth_bp
from app.routes.chatbot import chatbot_bp
from app.routes.health import health_bp
from app.routes.predictions import predictions_bp
from app.routes.screenings import screenings_bp
from app.routes.wellness import wellness_bp

__all__ = [
    "assessments_bp",
    "auth_bp",
    "chatbot_bp",
    "health_bp",
    "predictions_bp",
    "screenings_bp",
    "wellness_bp",
    "register_blueprints",
]


def register_blueprints(app: Flask) -> None:
    """Attach all API blueprints to the Flask application."""
    app.register_blueprint(health_bp, url_prefix="/api")
    app.register_blueprint(auth_bp, url_prefix="/api")
    app.register_blueprint(assessments_bp, url_prefix="/api")
    app.register_blueprint(predictions_bp, url_prefix="/api")
    app.register_blueprint(screenings_bp, url_prefix="/api")
    app.register_blueprint(chatbot_bp, url_prefix="/api")
    app.register_blueprint(wellness_bp, url_prefix="/api")
