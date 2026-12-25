"""SQLite connection management bound to the Flask request/app context."""

from __future__ import annotations

import os
import sqlite3
from pathlib import Path

from flask import Flask, current_app, g


def _configure_connection(conn: sqlite3.Connection) -> sqlite3.Connection:
    """Apply consistent settings to a SQLite connection."""
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def get_db() -> sqlite3.Connection:
    """Return a SQLite connection scoped to the current Flask application context."""
    db_path = str(current_app.config["DATABASE_PATH"])

    if db_path == ":memory:":
        conn = current_app.extensions.get("sqlite_memory_conn")
        if conn is None:
            conn = _configure_connection(sqlite3.connect(":memory:"))
            current_app.extensions["sqlite_memory_conn"] = conn
        return conn

    if "db" not in g:
        path_obj = Path(db_path)
        path_obj.parent.mkdir(parents=True, exist_ok=True)
        g.db = _configure_connection(sqlite3.connect(str(path_obj)))
        # Restrict database file permissions to owner-only on POSIX platforms.
        if os.name == "posix":
            try:
                os.chmod(path_obj, 0o600)
            except OSError:
                pass

    return g.db


def close_db(exception: BaseException | None = None) -> None:
    """Close the per-request SQLite connection, if one was opened."""
    conn: sqlite3.Connection | None = g.pop("db", None)
    if conn is not None:
        conn.close()


def init_app(app: Flask) -> None:
    """Register database teardown hooks on the Flask application."""
    app.teardown_appcontext(close_db)
