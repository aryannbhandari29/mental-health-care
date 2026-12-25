"""Parameterized SQLite queries for the screenings table (PHQ-9 & GAD-7)."""

from __future__ import annotations

import sqlite3


def insert_screening(
    conn: sqlite3.Connection,
    *,
    created_at: str,
    screening_type: str,
    answers_json: str,
    total_score: int,
    max_score: int,
    severity: str,
    safety_flagged: bool,
) -> int:
    """Insert a new screening row and return its generated ID."""
    cursor = conn.execute(
        """
        INSERT INTO screenings (
            created_at,
            screening_type,
            answers,
            total_score,
            max_score,
            severity,
            safety_flagged
        )
        VALUES (?, ?, ?, ?, ?, ?, ?);
        """,
        (
            created_at,
            screening_type,
            answers_json,
            total_score,
            max_score,
            severity,
            1 if safety_flagged else 0,
        ),
    )
    conn.commit()
    return int(cursor.lastrowid)


def fetch_screenings(
    conn: sqlite3.Connection,
    *,
    screening_type: str | None = None,
    limit: int | None = None,
) -> list[sqlite3.Row]:
    """Retrieve saved screening rows ordered from newest to oldest."""
    conditions: list[str] = []
    params: list[object] = []

    if screening_type is not None:
        conditions.append("screening_type = ?")
        params.append(screening_type)

    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    limit_clause = "LIMIT ?" if limit is not None else ""
    if limit is not None:
        params.append(limit)

    query = f"""
        SELECT
            id,
            created_at,
            screening_type,
            answers,
            total_score,
            max_score,
            severity,
            safety_flagged
        FROM screenings
        {where_clause}
        ORDER BY id DESC
        {limit_clause};
    """
    cursor = conn.execute(query, tuple(params))
    return list(cursor.fetchall())


def fetch_screening_by_id(
    conn: sqlite3.Connection,
    screening_id: int,
) -> sqlite3.Row | None:
    """Retrieve a single screening row by ID, or None if not found."""
    cursor = conn.execute(
        """
        SELECT
            id,
            created_at,
            screening_type,
            answers,
            total_score,
            max_score,
            severity,
            safety_flagged
        FROM screenings
        WHERE id = ?;
        """,
        (screening_id,),
    )
    return cursor.fetchone()


def delete_screening_by_id(
    conn: sqlite3.Connection,
    screening_id: int,
) -> bool:
    """Delete a single screening row by ID. Return True if a row was deleted."""
    cursor = conn.execute(
        "DELETE FROM screenings WHERE id = ?;",
        (screening_id,),
    )
    conn.commit()
    return cursor.rowcount > 0
