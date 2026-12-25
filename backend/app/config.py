"""Application configuration for the Mental Health Care API."""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent

# Load backend/.env if present without overriding explicit environment variables.
load_dotenv(BASE_DIR / ".env", override=False)


def _parse_bool(value: str | None, default: bool = False) -> bool:
    """Convert an environment variable string into a boolean."""
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _parse_origins(value: str | None, default: str = "http://localhost:5173") -> list[str]:
    """Parse a comma-separated list of allowed CORS origins (rejecting wildcards)."""
    raw = value if value is not None else default
    origins = [
        origin.strip()
        for origin in raw.split(",")
        if origin.strip() and origin.strip() != "*"
    ]
    return origins or [default]


class Config:
    """Base configuration shared across all environments."""

    SERVICE_NAME: str = os.getenv("SERVICE_NAME", "mental-health-care-api")
    SERVICE_VERSION: str = os.getenv("SERVICE_VERSION", "0.1.0")

    DEBUG: bool = _parse_bool(os.getenv("FLASK_DEBUG"), default=False)
    TESTING: bool = False

    HOST: str = os.getenv("FLASK_HOST", "127.0.0.1")
    PORT: int = int(os.getenv("FLASK_PORT", "5000"))

    CORS_ORIGINS: list[str] = _parse_origins(os.getenv("CORS_ORIGINS"))

    DATABASE_PATH: str = os.getenv(
        "DATABASE_PATH",
        str(BASE_DIR / "instance" / "mental_health.db"),
    )
    MODEL_PATH: str = os.getenv(
        "MODEL_PATH",
        str(BASE_DIR / "ml_models" / "mental_health_rf.joblib"),
    )
    MODEL_METADATA_PATH: str = os.getenv(
        "MODEL_METADATA_PATH",
        str(BASE_DIR / "ml_models" / "model_metadata.json"),
    )
    GEMINI_API_KEY: str | None = os.getenv("GEMINI_API_KEY") or None
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
    GEMINI_TIMEOUT_SECONDS: float = float(os.getenv("GEMINI_TIMEOUT_SECONDS", "25"))
    CHAT_MAX_MESSAGE_LENGTH: int = 2000
    CHAT_MAX_HISTORY_MESSAGES: int = 20
    CHAT_MAX_TOTAL_HISTORY_CHARS: int = 16000
    RATE_LIMIT_ENABLED: bool = _parse_bool(os.getenv("RATE_LIMIT_ENABLED"), default=True)
    CHAT_RATE_LIMIT_REQUESTS: int = int(os.getenv("CHAT_RATE_LIMIT_REQUESTS", "20"))
    CHAT_RATE_LIMIT_WINDOW_SECONDS: int = int(os.getenv("CHAT_RATE_LIMIT_WINDOW_SECONDS", "60"))
    AUTH_REQUIRED: bool = _parse_bool(os.getenv("AUTH_REQUIRED"), default=False)
    PREDICT_RATE_LIMIT_REQUESTS: int = int(os.getenv("PREDICT_RATE_LIMIT_REQUESTS", "30"))
    PREDICT_RATE_LIMIT_WINDOW_SECONDS: int = int(os.getenv("PREDICT_RATE_LIMIT_WINDOW_SECONDS", "60"))
    MAX_CONTENT_LENGTH: int = 1 * 1024 * 1024  # 1 MB request body limit


class DevelopmentConfig(Config):
    """Local development configuration."""

    DEBUG: bool = _parse_bool(os.getenv("FLASK_DEBUG"), default=True)


class TestingConfig(Config):
    """Automated testing configuration."""

    DEBUG: bool = False
    TESTING: bool = True
    DATABASE_PATH: str = ":memory:"
    RATE_LIMIT_ENABLED: bool = False


class ProductionConfig(Config):
    """Production configuration."""

    DEBUG: bool = False
    RATE_LIMIT_ENABLED: bool = True


CONFIG_MAP: dict[str, type[Config]] = {
    "development": DevelopmentConfig,
    "testing": TestingConfig,
    "production": ProductionConfig,
}


def get_config(env_name: str | None = None) -> type[Config]:
    """Return the configuration class for the requested environment name."""
    key = (env_name or os.getenv("FLASK_ENV", "development")).strip().lower()
    return CONFIG_MAP.get(key, DevelopmentConfig)
