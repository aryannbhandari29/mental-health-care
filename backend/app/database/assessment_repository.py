"""Parameterized SQLite queries for the assessments table."""

from __future__ import annotations

import sqlite3
from typing import Any


def insert_assessment(
    conn: sqlite3.Connection,
    *,
    created_at: str,
    assessment_data_json: str,
    predicted_category: str,
    estimated_probabilities_json: str,
    model_version: str,
) -> int:
    """Insert a new assessment row and return its generated ID."""
    cursor = conn.execute(
        """
        INSERT INTO assessments (
            created_at,
            assessment_data,
            predicted_category,
            estimated_probabilities,
            model_version
        )
        VALUES (?, ?, ?, ?, ?);
        """,
        (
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
) -> list[sqlite3.Row]:
    """Retrieve saved assessment rows ordered from newest to oldest."""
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
            ORDER BY id DESC
            LIMIT ?;
            """,
            (limit,),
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
            ORDER BY id DESC;
            """
        )
    return list(cursor.fetchall())


def fetch_assessment_by_id(
    conn: sqlite3.Connection,
    assessment_id: int,
) -> sqlite3.Row | None:
    """Retrieve a single assessment row by ID, or None if not found."""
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
        WHERE id = ?;
        """,
        (assessment_id,),
    )
    return cursor.fetchone()


def delete_assessment_by_id(
    conn: sqlite3.Connection,
    assessment_id: int,
) -> bool:
    """Delete a single assessment row by ID. Return True if a row was deleted."""
    cursor = conn.execute(
        "DELETE FROM assessments WHERE id = ?;",
        (assessment_id,),
    )
    conn.commit()
    return cursor.rowcount > 0
