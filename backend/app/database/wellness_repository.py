"""Parameterized SQLite queries for mood, journal, and breathing (student-scoped)."""

from __future__ import annotations

import sqlite3


# ---------------------------------------------------------------------------
# Mood entries
# ---------------------------------------------------------------------------
def insert_mood_entry(
    conn: sqlite3.Connection,
    *,
    created_at: str,
    entry_date: str,
    mood_score: int,
    emotions_json: str,
    note: str,
    student_id: str = "local",
) -> int:
    cursor = conn.execute(
        """
        INSERT INTO mood_entries (student_id, created_at, entry_date, mood_score, emotions, note)
        VALUES (?, ?, ?, ?, ?, ?);
        """,
        (student_id, created_at, entry_date, mood_score, emotions_json, note),
    )
    conn.commit()
    return int(cursor.lastrowid)


def fetch_mood_entries(
    conn: sqlite3.Connection,
    *,
    since_date: str | None = None,
    student_id: str = "local",
) -> list[sqlite3.Row]:
    if since_date is not None:
        cursor = conn.execute(
            """
            SELECT id, created_at, entry_date, mood_score, emotions, note
            FROM mood_entries
            WHERE student_id = ? AND entry_date >= ?
            ORDER BY entry_date DESC, id DESC;
            """,
            (student_id, since_date),
        )
    else:
        cursor = conn.execute(
            """
            SELECT id, created_at, entry_date, mood_score, emotions, note
            FROM mood_entries
            WHERE student_id = ?
            ORDER BY entry_date DESC, id DESC;
            """,
            (student_id,),
        )
    return list(cursor.fetchall())


def fetch_mood_entry_by_id(
    conn: sqlite3.Connection,
    entry_id: int,
    *,
    student_id: str = "local",
) -> sqlite3.Row | None:
    cursor = conn.execute(
        """
        SELECT id, created_at, entry_date, mood_score, emotions, note
        FROM mood_entries
        WHERE id = ? AND student_id = ?;
        """,
        (entry_id, student_id),
    )
    return cursor.fetchone()


def delete_mood_entry_by_id(
    conn: sqlite3.Connection,
    entry_id: int,
    *,
    student_id: str = "local",
) -> bool:
    cursor = conn.execute(
        "DELETE FROM mood_entries WHERE id = ? AND student_id = ?;",
        (entry_id, student_id),
    )
    conn.commit()
    return cursor.rowcount > 0


# ---------------------------------------------------------------------------
# Private journal entries
# ---------------------------------------------------------------------------
def insert_journal_entry(
    conn: sqlite3.Connection,
    *,
    created_at: str,
    updated_at: str,
    title: str,
    content: str,
    emotions_json: str,
    student_id: str = "local",
) -> int:
    cursor = conn.execute(
        """
        INSERT INTO journal_entries (
            student_id, created_at, updated_at, title, content, emotions
        )
        VALUES (?, ?, ?, ?, ?, ?);
        """,
        (student_id, created_at, updated_at, title, content, emotions_json),
    )
    conn.commit()
    return int(cursor.lastrowid)


def fetch_journal_entries(
    conn: sqlite3.Connection,
    *,
    search: str | None = None,
    emotion: str | None = None,
    limit: int | None = None,
    student_id: str = "local",
) -> list[sqlite3.Row]:
    conditions: list[str] = ["student_id = ?"]
    params: list[object] = [student_id]

    if search:
        like_term = f"%{search}%"
        conditions.append("(title LIKE ? OR content LIKE ?)")
        params.extend([like_term, like_term])

    if emotion:
        conditions.append("emotions LIKE ?")
        params.append(f'%"{emotion}"%')

    where_clause = f"WHERE {' AND '.join(conditions)}"
    limit_clause = "LIMIT ?" if limit is not None else ""
    if limit is not None:
        params.append(limit)

    cursor = conn.execute(
        f"""
        SELECT id, created_at, updated_at, title, content, emotions
        FROM journal_entries
        {where_clause}
        ORDER BY id DESC
        {limit_clause};
        """,
        tuple(params),
    )
    return list(cursor.fetchall())


def fetch_journal_entry_by_id(
    conn: sqlite3.Connection,
    entry_id: int,
    *,
    student_id: str = "local",
) -> sqlite3.Row | None:
    cursor = conn.execute(
        """
        SELECT id, created_at, updated_at, title, content, emotions
        FROM journal_entries
        WHERE id = ? AND student_id = ?;
        """,
        (entry_id, student_id),
    )
    return cursor.fetchone()


def update_journal_entry_by_id(
    conn: sqlite3.Connection,
    entry_id: int,
    *,
    updated_at: str,
    title: str,
    content: str,
    emotions_json: str,
    student_id: str = "local",
) -> bool:
    cursor = conn.execute(
        """
        UPDATE journal_entries
        SET updated_at = ?, title = ?, content = ?, emotions = ?
        WHERE id = ? AND student_id = ?;
        """,
        (updated_at, title, content, emotions_json, entry_id, student_id),
    )
    conn.commit()
    return cursor.rowcount > 0


def delete_journal_entry_by_id(
    conn: sqlite3.Connection,
    entry_id: int,
    *,
    student_id: str = "local",
) -> bool:
    cursor = conn.execute(
        "DELETE FROM journal_entries WHERE id = ? AND student_id = ?;",
        (entry_id, student_id),
    )
    conn.commit()
    return cursor.rowcount > 0


# ---------------------------------------------------------------------------
# Breathing sessions
# ---------------------------------------------------------------------------
def insert_breathing_session(
    conn: sqlite3.Connection,
    *,
    created_at: str,
    exercise_type: str,
    duration_seconds: int,
    cycles_completed: int,
    student_id: str = "local",
) -> int:
    cursor = conn.execute(
        """
        INSERT INTO breathing_sessions (
            student_id,
            created_at,
            exercise_type,
            duration_seconds,
            cycles_completed
        )
        VALUES (?, ?, ?, ?, ?);
        """,
        (student_id, created_at, exercise_type, duration_seconds, cycles_completed),
    )
    conn.commit()
    return int(cursor.lastrowid)


def fetch_breathing_sessions(
    conn: sqlite3.Connection,
    *,
    limit: int | None = None,
    student_id: str = "local",
) -> list[sqlite3.Row]:
    if limit is not None:
        cursor = conn.execute(
            """
            SELECT id, created_at, exercise_type, duration_seconds, cycles_completed
            FROM breathing_sessions
            WHERE student_id = ?
            ORDER BY id DESC
            LIMIT ?;
            """,
            (student_id, limit),
        )
    else:
        cursor = conn.execute(
            """
            SELECT id, created_at, exercise_type, duration_seconds, cycles_completed
            FROM breathing_sessions
            WHERE student_id = ?
            ORDER BY id DESC;
            """,
            (student_id,),
        )
    return list(cursor.fetchall())


def fetch_breathing_session_by_id(
    conn: sqlite3.Connection,
    session_id: int,
    *,
    student_id: str = "local",
) -> sqlite3.Row | None:
    cursor = conn.execute(
        """
        SELECT id, created_at, exercise_type, duration_seconds, cycles_completed
        FROM breathing_sessions
        WHERE id = ? AND student_id = ?;
        """,
        (session_id, student_id),
    )
    return cursor.fetchone()


def delete_breathing_session_by_id(
    conn: sqlite3.Connection,
    session_id: int,
    *,
    student_id: str = "local",
) -> bool:
    cursor = conn.execute(
        "DELETE FROM breathing_sessions WHERE id = ? AND student_id = ?;",
        (session_id, student_id),
    )
    conn.commit()
    return cursor.rowcount > 0
