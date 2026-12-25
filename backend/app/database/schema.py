"""SQLite schema definitions and idempotent initialization helpers."""

from __future__ import annotations

import sqlite3

from flask import Flask

from app.database.connection import get_db

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS students (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash TEXT PRIMARY KEY,
    student_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ai_privacy_preferences (
    student_id TEXT PRIMARY KEY,
    share_phq9 INTEGER NOT NULL DEFAULT 1,
    share_gad7 INTEGER NOT NULL DEFAULT 1,
    share_workplace INTEGER NOT NULL DEFAULT 1,
    share_moods INTEGER NOT NULL DEFAULT 1,
    share_journal INTEGER NOT NULL DEFAULT 0,
    journal_consent_at TEXT,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assessments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id TEXT NOT NULL DEFAULT 'local',
    created_at TEXT NOT NULL,
    assessment_data TEXT NOT NULL,
    predicted_category TEXT NOT NULL,
    estimated_probabilities TEXT NOT NULL,
    model_version TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS screenings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id TEXT NOT NULL DEFAULT 'local',
    created_at TEXT NOT NULL,
    screening_type TEXT NOT NULL CHECK (screening_type IN ('phq9', 'gad7')),
    answers TEXT NOT NULL,
    total_score INTEGER NOT NULL,
    max_score INTEGER NOT NULL,
    severity TEXT NOT NULL,
    safety_flagged INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS mood_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id TEXT NOT NULL DEFAULT 'local',
    created_at TEXT NOT NULL,
    entry_date TEXT NOT NULL,
    mood_score INTEGER NOT NULL CHECK (mood_score BETWEEN 1 AND 10),
    emotions TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS journal_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id TEXT NOT NULL DEFAULT 'local',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    emotions TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS breathing_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id TEXT NOT NULL DEFAULT 'local',
    created_at TEXT NOT NULL,
    exercise_type TEXT NOT NULL CHECK (exercise_type IN ('box', '4-7-8', 'deep')),
    duration_seconds INTEGER NOT NULL CHECK (duration_seconds BETWEEN 10 AND 3600),
    cycles_completed INTEGER NOT NULL CHECK (cycles_completed BETWEEN 1 AND 100)
);
"""

# Tables that require student_id for strict per-user isolation on legacy databases.
USER_SCOPED_TABLES: tuple[str, ...] = (
    "assessments",
    "screenings",
    "mood_entries",
    "journal_entries",
    "breathing_sessions",
)


def _ensure_student_id_columns(conn: sqlite3.Connection) -> None:
    """Safely migrate pre-existing single-user tables by adding student_id."""
    for table in USER_SCOPED_TABLES:
        cols = {row[1] for row in conn.execute(f"PRAGMA table_info({table});").fetchall()}
        if "student_id" not in cols:
            conn.execute(
                f"ALTER TABLE {table} ADD COLUMN student_id TEXT NOT NULL DEFAULT 'local';"
            )
        conn.execute(
            f"CREATE INDEX IF NOT EXISTS idx_{table}_student_id ON {table}(student_id);"
        )


def init_db(app: Flask) -> None:
    """Create database tables and apply safe idempotent column migrations."""
    with app.app_context():
        conn = get_db()
        conn.executescript(SCHEMA_SQL)
        _ensure_student_id_columns(conn)
        conn.commit()
