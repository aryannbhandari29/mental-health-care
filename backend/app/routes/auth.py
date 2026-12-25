"""Student authentication routes (register, login, logout, profile)."""

from __future__ import annotations

from flask import Blueprint, Response, jsonify, request

from app.services.student_auth_service import (
    AuthConflictError,
    AuthUnauthorizedError,
    AuthValidationError,
    get_student_profile,
    login_student,
    register_student,
    resolve_current_student_id,
    revoke_current_session,
)

auth_bp = Blueprint("auth", __name__)


@auth_bp.post("/auth/register")
def register() -> tuple[Response, int]:
    payload = request.get_json(silent=True)
    if payload is None:
        return jsonify({"error": "Bad Request", "message": "Request body must be valid JSON."}), 400
    try:
        result = register_student(payload)
    except AuthValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400
    except AuthConflictError as exc:
        return jsonify({"error": "Conflict", "message": str(exc)}), 409
    return jsonify(result), 201


@auth_bp.post("/auth/login")
def login() -> tuple[Response, int]:
    payload = request.get_json(silent=True)
    if payload is None:
        return jsonify({"error": "Bad Request", "message": "Request body must be valid JSON."}), 400
    try:
        result = login_student(payload)
    except AuthValidationError as exc:
        return jsonify({"error": "Bad Request", "message": str(exc)}), 400
    except AuthUnauthorizedError as exc:
        return jsonify({"error": "Unauthorized", "message": str(exc)}), 401
    return jsonify(result), 200


@auth_bp.post("/auth/logout")
def logout() -> tuple[Response, int]:
    try:
        revoke_current_session()
    except AuthUnauthorizedError:
        pass
    return jsonify({"message": "Signed out."}), 200


@auth_bp.get("/auth/me")
def me() -> tuple[Response, int]:
    student_id = resolve_current_student_id()
    return jsonify({"student": get_student_profile(student_id)}), 200
