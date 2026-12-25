"""Lightweight student authentication and request-scoped identity resolution.

Uses Python standard library primitives only (hashlib.scrypt, hmac, secrets):
    - Passwords are stored as salted scrypt hashes.
    - Session tokens are stored as SHA-256 hashes inside auth_sessions.
    - Tokens are passed via Authorization: Bearer <token>.
    - When no token is supplied and AUTH_REQUIRED is false (default local mode),
      requests resolve to the isolated 'local' student namespace so existing
      single-user workflows and tests continue working seamlessly.
"""

from __future__ import annotations

import hashlib
import hmac
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

from flask import current_app, request

from app.database import get_db

DEFAULT_LOCAL_STUDENT_ID = "local"
SESSION_TTL_DAYS = 7
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class AuthError(Exception):
    """Base authentication error."""


class AuthValidationError(AuthError):
    """Raised when registration/login input is invalid."""


class AuthUnauthorizedError(AuthError):
    """Raised when credentials or bearer token are invalid or expired."""


class AuthConflictError(AuthError):
    """Raised when attempting to register an already existing email."""


def _hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1)
    return f"scrypt${salt.hex()}${digest.hex()}"


def _verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, salt_hex, digest_hex = stored_hash.split("$", 2)
        if scheme != "scrypt":
            return False
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(digest_hex)
    except (ValueError, TypeError):
        return False
    actual = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1)
    return hmac.compare_digest(actual, expected)


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _issue_session(student_id: str) -> str:
    token = secrets.token_urlsafe(32)
    now = _utc_now()
    expires = now + timedelta(days=SESSION_TTL_DAYS)
    conn = get_db()
    conn.execute(
        """
        INSERT INTO auth_sessions (token_hash, student_id, created_at, expires_at)
        VALUES (?, ?, ?, ?);
        """,
        (_hash_token(token), student_id, now.isoformat(), expires.isoformat()),
    )
    conn.commit()
    return token


def register_student(payload: Any) -> dict[str, Any]:
    """Create a new student account and issue a session bearer token."""
    if not isinstance(payload, dict):
        raise AuthValidationError("Request body must be a JSON object.")

    raw_email = payload.get("email")
    raw_name = payload.get("display_name")
    raw_password = payload.get("password")

    if not isinstance(raw_email, str) or not _EMAIL_RE.match(raw_email.strip().lower()):
        raise AuthValidationError("Please provide a valid email address.")
    email = raw_email.strip().lower()

    if not isinstance(raw_name, str) or not raw_name.strip():
        raise AuthValidationError("'display_name' is required.")
    display_name = raw_name.strip()[:80]

    if not isinstance(raw_password, str) or len(raw_password) < 8:
        raise AuthValidationError("Password must be at least 8 characters long.")
    if len(raw_password) > 128:
        raise AuthValidationError("Password must be at most 128 characters.")

    student_id = f"stu_{secrets.token_hex(12)}"
    now_iso = _utc_now().isoformat()
    conn = get_db()
    existing = conn.execute("SELECT id FROM students WHERE email = ?;", (email,)).fetchone()
    if existing is not None:
        raise AuthConflictError("An account with that email already exists.")

    conn.execute(
        """
        INSERT INTO students (id, email, display_name, password_hash, created_at)
        VALUES (?, ?, ?, ?, ?);
        """,
        (student_id, email, display_name, _hash_password(raw_password), now_iso),
    )
    conn.commit()

    token = _issue_session(student_id)
    return {
        "token": token,
        "student": {
            "id": student_id,
            "email": email,
            "display_name": display_name,
        },
    }


def login_student(payload: Any) -> dict[str, Any]:
    """Authenticate an existing student and issue a session bearer token."""
    if not isinstance(payload, dict):
        raise AuthValidationError("Request body must be a JSON object.")

    raw_email = payload.get("email")
    raw_password = payload.get("password")
    if not isinstance(raw_email, str) or not isinstance(raw_password, str):
        raise AuthValidationError("Email and password are required.")

    email = raw_email.strip().lower()
    conn = get_db()
    row = conn.execute(
        "SELECT id, email, display_name, password_hash FROM students WHERE email = ?;",
        (email,),
    ).fetchone()
    if row is None or not _verify_password(raw_password, row["password_hash"]):
        raise AuthUnauthorizedError("Invalid email or password.")

    token = _issue_session(row["id"])
    return {
        "token": token,
        "student": {
            "id": row["id"],
            "email": row["email"],
            "display_name": row["display_name"],
        },
    }


def revoke_current_session() -> None:
    """Revoke the bearer token supplied on the current request, if any."""
    token = _extract_bearer_token()
    if not token:
        return
    conn = get_db()
    conn.execute("DELETE FROM auth_sessions WHERE token_hash = ?;", (_hash_token(token),))
    conn.commit()


def _extract_bearer_token() -> str | None:
    header = request.headers.get("Authorization", "")
    if not header:
        return None
    parts = header.split(None, 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise AuthUnauthorizedError("Authorization header must use Bearer token format.")
    token = parts[1].strip()
    if not token:
        raise AuthUnauthorizedError("Bearer token must not be empty.")
    return token


def resolve_current_student_id() -> str:
    """Resolve the authenticated student_id for the active Flask request.

    - If an Authorization header is present, it MUST be valid and unexpired.
    - If omitted and AUTH_REQUIRED is true, raises AuthUnauthorizedError.
    - If omitted and AUTH_REQUIRED is false (default local mode), returns 'local'.
    """
    token = _extract_bearer_token()
    if token is None:
        if current_app.config.get("AUTH_REQUIRED", False):
            raise AuthUnauthorizedError("Authentication required.")
        return DEFAULT_LOCAL_STUDENT_ID

    conn = get_db()
    row = conn.execute(
        "SELECT student_id, expires_at FROM auth_sessions WHERE token_hash = ?;",
        (_hash_token(token),),
    ).fetchone()
    if row is None:
        raise AuthUnauthorizedError("Invalid or expired session token.")

    try:
        expires_at = datetime.fromisoformat(row["expires_at"])
    except ValueError as exc:
        raise AuthUnauthorizedError("Invalid session token.") from exc
    if expires_at <= _utc_now():
        conn.execute("DELETE FROM auth_sessions WHERE token_hash = ?;", (_hash_token(token),))
        conn.commit()
        raise AuthUnauthorizedError("Session token has expired.")

    return str(row["student_id"])


def get_student_profile(student_id: str) -> dict[str, Any]:
    """Return safe public profile metadata for the resolved student_id."""
    if student_id == DEFAULT_LOCAL_STUDENT_ID:
        return {
            "id": DEFAULT_LOCAL_STUDENT_ID,
            "authenticated": False,
            "mode": "local",
            "display_name": "Local Student Profile",
        }
    conn = get_db()
    row = conn.execute(
        "SELECT id, email, display_name FROM students WHERE id = ?;",
        (student_id,),
    ).fetchone()
    if row is None:
        raise AuthUnauthorizedError("Student account not found.")
    return {
        "id": row["id"],
        "authenticated": True,
        "mode": "account",
        "email": row["email"],
        "display_name": row["display_name"],
    }
