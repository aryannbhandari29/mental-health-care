"""Parameterized SQLite queries for the assessments table (student-scoped)."""

from __future__ import annotations

import sqlite3


def insert_assessment(
    conn: sqlite3.Connection,
    *,
    created_at: str,
    assessment_data_json: str,
    predicted_category: str,
    estimated_probabilities_json: str,
    model_version: str,
    student_id: str = "local",
) -> int:
    """Insert a new assessment row and return its generated ID."""
    cursor = conn.execute(
        """
        INSERT INTO assessments (
            student_id,
            created_at,
            assessment_data,
            predicted_category,
            estimated_probabilities,
            model_version
        )
        VALUES (?, ?, ?, ?, ?, ?);
        """,
        (
            student_id,
            created_at,
            assessment_data_json,
            predicted_category,
            estimated_probabilities_json,
            model_version,
        ),
    )
    conn.commit()
    return int(cursor.lastrowid)


def fetch_assessments(
    conn: sqlite3.Connection,
    *,
    limit: int | None = None,
    student_id: str = "local",
) -> list[sqlite3.Row]:
    """Retrieve saved assessment rows for student_id ordered newest to oldest."""
    if limit is not None:
        cursor = conn.execute(
            """
            SELECT
                id,
                created_at,
                assessment_data,
                predicted_category,
                estimated_probabilities,
                model_version
            FROM assessments
            WHERE student_id = ?
            ORDER BY id DESC
            LIMIT ?;
            """,
            (student_id, limit),
        )
    else:
        cursor = conn.execute(
            """
            SELECT
                id,
                created_at,
                assessment_data,
                predicted_category,
                estimated_probabilities,
                model_version
            FROM assessments
            WHERE student_id = ?
            ORDER BY id DESC;
            """,
            (student_id,),
        )
    return list(cursor.fetchall())


def fetch_assessment_by_id(
    conn: sqlite3.Connection,
    assessment_id: int,
    *,
    student_id: str = "local",
) -> sqlite3.Row | None:
    """Retrieve a single assessment row by ID scoped to student_id."""
    cursor = conn.execute(
        """
        SELECT
            id,
            created_at,
            assessment_data,
            predicted_category,
            estimated_probabilities,
            model_version
        FROM assessments
        WHERE id = ? AND student_id = ?;
        """,
        (assessment_id, student_id),
    )
    return cursor.fetchone()


def delete_assessment_by_id(
    conn: sqlite3.Connection,
    assessment_id: int,
    *,
    student_id: str = "local",
) -> bool:
    """Delete a single assessment row by ID scoped to student_id."""
    cursor = conn.execute(
        "DELETE FROM assessments WHERE id = ? AND student_id = ?;",
        (assessment_id, student_id),
    )
    conn.commit()
    return cursor.rowcount > 0
