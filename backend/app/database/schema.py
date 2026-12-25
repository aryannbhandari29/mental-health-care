"""SQLite schema definitions and initialization helpers."""

from __future__ import annotations

from flask import Flask

from app.database.connection import get_db

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS assessments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    assessment_data TEXT NOT NULL,
    predicted_category TEXT NOT NULL,
    estimated_probabilities TEXT NOT NULL,
    model_version TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS screenings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
    created_at TEXT NOT NULL,
    entry_date TEXT NOT NULL,
    mood_score INTEGER NOT NULL CHECK (mood_score BETWEEN 1 AND 10),
    emotions TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS journal_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    emotions TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS breathing_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    exercise_type TEXT NOT NULL CHECK (exercise_type IN ('box', '4-7-8', 'deep')),
    duration_seconds INTEGER NOT NULL CHECK (duration_seconds BETWEEN 10 AND 3600),
    cycles_completed INTEGER NOT NULL CHECK (cycles_completed BETWEEN 1 AND 100)
);
"""


def init_db(app: Flask) -> None:
    """Create database tables if they do not already exist."""
    with app.app_context():
        conn = get_db()
        conn.executescript(SCHEMA_SQL)
        conn.commit()
