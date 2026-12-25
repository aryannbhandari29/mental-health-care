"""Parameterized SQLite queries for the screenings table (student-scoped)."""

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
    student_id: str = "local",
) -> int:
    """Insert a new screening row and return its generated ID."""
    cursor = conn.execute(
        """
        INSERT INTO screenings (
            student_id,
            created_at,
            screening_type,
            answers,
            total_score,
            max_score,
            severity,
            safety_flagged
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?);
        """,
        (
            student_id,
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
    student_id: str = "local",
) -> list[sqlite3.Row]:
    """Retrieve saved screening rows for student_id ordered newest to oldest."""
    conditions: list[str] = ["student_id = ?"]
    params: list[object] = [student_id]

    if screening_type is not None:
        conditions.append("screening_type = ?")
        params.append(screening_type)

    where_clause = f"WHERE {' AND '.join(conditions)}"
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
    *,
    student_id: str = "local",
) -> sqlite3.Row | None:
    """Retrieve a single screening row by ID scoped to student_id."""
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
        WHERE id = ? AND student_id = ?;
        """,
        (screening_id, student_id),
    )
    return cursor.fetchone()


def delete_screening_by_id(
    conn: sqlite3.Connection,
    screening_id: int,
    *,
    student_id: str = "local",
) -> bool:
    """Delete a single screening row by ID scoped to student_id."""
    cursor = conn.execute(
        "DELETE FROM screenings WHERE id = ? AND student_id = ?;",
        (screening_id, student_id),
    )
    conn.commit()
    return cursor.rowcount > 0
