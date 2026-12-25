"""Personalized AI context engine with consent gating and strict user isolation.

Design & Privacy Principles:
    - Always scoped strictly to the resolved student_id (WHERE student_id = ?).
    - Checks AI data-sharing preferences BEFORE querying sensitive tables.
    - Private journal entries are EXCLUDED by default and queried ONLY when
      share_journal == 1 AND journal_consent_at is recorded.
    - Never relies on frontend-supplied scores or assessment payloads.
    - Never logs raw assessment answers, mood notes, or journal text.
    - Explicitly labels unavailable vs. unconsented sections so Gemini does
      not invent results.
"""

from __future__ import annotations

import json
import logging
import re
import sqlite3
from collections import Counter
from datetime import datetime, timezone
from typing import Any

from app.database import get_db
from app.services.screening_service import (
    GAD7_QUESTIONS,
    PHQ9_QUESTIONS,
    RESPONSE_OPTIONS,
)

logger = logging.getLogger(__name__)

RECENT_ASSESSMENT_DAYS = 14
MAX_JOURNAL_ENTRIES = 5
MAX_JOURNAL_EXCERPT_CHARS = 400
MAX_MOOD_ENTRIES = 14
MAX_MOOD_NOTE_CHARS = 160
MAX_SCREENING_HISTORY = 3

ALLOWED_PREF_FIELDS = frozenset(
    {
        "share_phq9",
        "share_gad7",
        "share_workplace",
        "share_moods",
        "share_journal",
        "journal_consent",
    }
)

_RESPONSE_LABEL_MAP: dict[int, str] = {
    int(opt["value"]): str(opt["label"]) for opt in RESPONSE_OPTIONS
}

# Gentle, high-signal screening recommendation patterns (avoid casual stress noise).
_DEPRESSIVE_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(
        r"\b(persistent(ly)?\s+(sad|down|low)|always\s+sad|feel(?:ing)?\s+hopeless|hopelessness)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(lost\s+interest|little\s+interest|no\s+pleasure|no\s+motivation|feel(?:ing)?\s+empty|worthless|feeling\s+depressed|been\s+depressed)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(can'?t\s+(concentrate|focus|sleep|get\s+out\s+of\s+bed)|sleeping\s+too\s+much|low\s+energy\s+(every\s+day|for\s+weeks))\b",
        re.IGNORECASE,
    ),
)

_ANXIETY_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(
        r"\b(excessive(ly)?\s+worry|can'?t\s+stop\s+worrying|constant(ly)?\s+worried|worrying\s+too\s+much)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(feeling\s+anxious|persistent\s+anxiety|very\s+nervous|on\s+edge|restless(ness)?|trouble\s+relaxing|constantly\s+overwhelmed|racing\s+thoughts|panic\s+attack)\b",
        re.IGNORECASE,
    ),
)

_WORKPLACE_KEY_FIELDS: tuple[str, ...] = (
    "work_interfere",
    "benefits",
    "care_options",
    "wellness_program",
    "seek_help",
    "coworkers",
    "supervisor",
    "mental_health_consequence",
    "family_history",
    "remote_work",
)


class PrivacyConsentError(Exception):
    """Raised when enabling journal AI sharing without explicit consent."""


class PrivacyValidationError(Exception):
    """Raised when AI privacy preference payload is invalid."""


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _days_since(iso_timestamp: str | None) -> int | None:
    if not iso_timestamp:
        return None
    try:
        dt = datetime.fromisoformat(iso_timestamp)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        delta = datetime.now(timezone.utc) - dt
        return max(0, delta.days)
    except ValueError:
        return None


def _short_date(iso_timestamp: str | None) -> str:
    if not iso_timestamp:
        return "unknown date"
    return str(iso_timestamp)[:10]


def _default_preferences(student_id: str) -> dict[str, Any]:
    return {
        "student_id": student_id,
        "share_phq9": True,
        "share_gad7": True,
        "share_workplace": True,
        "share_moods": True,
        "share_journal": False,
        "journal_consent_at": None,
        "updated_at": None,
    }


def get_ai_preferences(student_id: str) -> dict[str, Any]:
    """Return AI personalization sharing preferences for the given student."""
    conn = get_db()
    row = conn.execute(
        """
        SELECT
            student_id,
            share_phq9,
            share_gad7,
            share_workplace,
            share_moods,
            share_journal,
            journal_consent_at,
            updated_at
        FROM ai_privacy_preferences
        WHERE student_id = ?;
        """,
        (student_id,),
    ).fetchone()
    if row is None:
        return _default_preferences(student_id)
    return {
        "student_id": row["student_id"],
        "share_phq9": bool(row["share_phq9"]),
        "share_gad7": bool(row["share_gad7"]),
        "share_workplace": bool(row["share_workplace"]),
        "share_moods": bool(row["share_moods"]),
        "share_journal": bool(row["share_journal"] and row["journal_consent_at"]),
        "journal_consent_at": row["journal_consent_at"],
        "updated_at": row["updated_at"],
    }


def update_ai_preferences(student_id: str, payload: Any) -> dict[str, Any]:
    """Update AI personalization sharing preferences with strict journal consent."""
    if not isinstance(payload, dict):
        raise PrivacyValidationError("Request body must be a JSON object.")

    unexpected = sorted(set(payload.keys()) - ALLOWED_PREF_FIELDS)
    if unexpected:
        raise PrivacyValidationError(f"Unexpected field(s): {', '.join(unexpected)}.")

    current = get_ai_preferences(student_id)
    next_prefs = {
        "share_phq9": current["share_phq9"],
        "share_gad7": current["share_gad7"],
        "share_workplace": current["share_workplace"],
        "share_moods": current["share_moods"],
        "share_journal": current["share_journal"],
    }
    for key in ("share_phq9", "share_gad7", "share_workplace", "share_moods", "share_journal"):
        if key in payload:
            if not isinstance(payload[key], bool):
                raise PrivacyValidationError(f"'{key}' must be a boolean.")
            next_prefs[key] = payload[key]

    journal_consent_at = current["journal_consent_at"]
    if next_prefs["share_journal"]:
        if not current["share_journal"] or "journal_consent" in payload:
            explicit = payload.get("journal_consent")
            if explicit is not True:
                raise PrivacyConsentError(
                    "Explicit consent ('journal_consent': true) is required before "
                    "sharing private journal entries with AI Support."
                )
            journal_consent_at = _utc_now_iso()
    else:
        journal_consent_at = None

    now_iso = _utc_now_iso()
    conn = get_db()
    conn.execute(
        """
        INSERT INTO ai_privacy_preferences (
            student_id,
            share_phq9,
            share_gad7,
            share_workplace,
            share_moods,
            share_journal,
            journal_consent_at,
            updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(student_id) DO UPDATE SET
            share_phq9 = excluded.share_phq9,
            share_gad7 = excluded.share_gad7,
            share_workplace = excluded.share_workplace,
            share_moods = excluded.share_moods,
            share_journal = excluded.share_journal,
            journal_consent_at = excluded.journal_consent_at,
            updated_at = excluded.updated_at;
        """,
        (
            student_id,
            1 if next_prefs["share_phq9"] else 0,
            1 if next_prefs["share_gad7"] else 0,
            1 if next_prefs["share_workplace"] else 0,
            1 if next_prefs["share_moods"] else 0,
            1 if next_prefs["share_journal"] else 0,
            journal_consent_at,
            now_iso,
        ),
    )
    conn.commit()
    return get_ai_preferences(student_id)


def get_student_record_counts(student_id: str) -> dict[str, int]:
    """Return safe counts of saved records belonging solely to student_id."""
    conn = get_db()
    phq9_count = conn.execute(
        "SELECT COUNT(*) FROM screenings WHERE student_id = ? AND screening_type = 'phq9';",
        (student_id,),
    ).fetchone()[0]
    gad7_count = conn.execute(
        "SELECT COUNT(*) FROM screenings WHERE student_id = ? AND screening_type = 'gad7';",
        (student_id,),
    ).fetchone()[0]
    workplace_count = conn.execute(
        "SELECT COUNT(*) FROM assessments WHERE student_id = ?;",
        (student_id,),
    ).fetchone()[0]
    mood_count = conn.execute(
        "SELECT COUNT(*) FROM mood_entries WHERE student_id = ?;",
        (student_id,),
    ).fetchone()[0]
    journal_count = conn.execute(
        "SELECT COUNT(*) FROM journal_entries WHERE student_id = ?;",
        (student_id,),
    ).fetchone()[0]
    breathing_count = conn.execute(
        "SELECT COUNT(*) FROM breathing_sessions WHERE student_id = ?;",
        (student_id,),
    ).fetchone()[0]
    return {
        "phq9": int(phq9_count),
        "gad7": int(gad7_count),
        "workplace": int(workplace_count),
        "moods": int(mood_count),
        "journal": int(journal_count),
        "breathing": int(breathing_count),
    }


def delete_all_student_records(student_id: str) -> dict[str, int]:
    """Delete all saved wellness, screening, and survey records for student_id only."""
    conn = get_db()
    deleted = {
        "assessments": conn.execute(
            "DELETE FROM assessments WHERE student_id = ?;", (student_id,)
        ).rowcount,
        "screenings": conn.execute(
            "DELETE FROM screenings WHERE student_id = ?;", (student_id,)
        ).rowcount,
        "mood_entries": conn.execute(
            "DELETE FROM mood_entries WHERE student_id = ?;", (student_id,)
        ).rowcount,
        "journal_entries": conn.execute(
            "DELETE FROM journal_entries WHERE student_id = ?;", (student_id,)
        ).rowcount,
        "breathing_sessions": conn.execute(
            "DELETE FROM breathing_sessions WHERE student_id = ?;", (student_id,)
        ).rowcount,
    }
    conn.execute(
        """
        UPDATE ai_privacy_preferences
        SET share_journal = 0, journal_consent_at = NULL, updated_at = ?
        WHERE student_id = ?;
        """,
        (_utc_now_iso(), student_id),
    )
    conn.commit()
    return {k: int(v) for k, v in deleted.items()}


def _build_screening_section(
    conn: sqlite3.Connection,
    student_id: str,
    screening_type: str,
    questions: list[str],
) -> dict[str, Any]:
    rows = conn.execute(
        """
        SELECT created_at, answers, total_score, max_score, severity, safety_flagged
        FROM screenings
        WHERE student_id = ? AND screening_type = ?
        ORDER BY id DESC
        LIMIT ?;
        """,
        (student_id, screening_type, MAX_SCREENING_HISTORY),
    ).fetchall()

    if not rows:
        return {"available": False}

    latest = rows[0]
    raw_answers = json.loads(latest["answers"])
    item_responses = []
    for idx, val in enumerate(raw_answers):
        q_text = questions[idx] if idx < len(questions) else f"Question {idx + 1}"
        item_responses.append(
            {
                "number": idx + 1,
                "question": q_text,
                "score": val,
                "label": _RESPONSE_LABEL_MAP.get(int(val), str(val)),
            }
        )

    days_ago = _days_since(latest["created_at"])
    previous = [
        {
            "date": _short_date(r["created_at"]),
            "total_score": r["total_score"],
            "max_score": r["max_score"],
            "severity": r["severity"],
        }
        for r in rows[1:]
    ]

    return {
        "available": True,
        "latest": {
            "date": _short_date(latest["created_at"]),
            "days_ago": days_ago,
            "is_recent": days_ago is not None and days_ago <= RECENT_ASSESSMENT_DAYS,
            "total_score": int(latest["total_score"]),
            "max_score": int(latest["max_score"]),
            "severity": latest["severity"],
            "safety_flagged": bool(latest["safety_flagged"]),
            "responses": item_responses,
        },
        "previous": previous,
    }


def _build_workplace_section(conn: sqlite3.Connection, student_id: str) -> dict[str, Any]:
    rows = conn.execute(
        """
        SELECT created_at, assessment_data, predicted_category, estimated_probabilities
        FROM assessments
        WHERE student_id = ?
        ORDER BY id DESC
        LIMIT 2;
        """,
        (student_id,),
    ).fetchall()
    if not rows:
        return {"available": False}

    latest = rows[0]
    data = json.loads(latest["assessment_data"])
    probs = json.loads(latest["estimated_probabilities"])
    highlights = {
        k: data[k] for k in _WORKPLACE_KEY_FIELDS if k in data and data[k] not in (None, "")
    }
    previous = [
        {"date": _short_date(r["created_at"]), "pattern_category": r["predicted_category"]}
        for r in rows[1:]
    ]
    return {
        "available": True,
        "historical_survey_pattern_only": True,
        "latest": {
            "date": _short_date(latest["created_at"]),
            "days_ago": _days_since(latest["created_at"]),
            "pattern_category": latest["predicted_category"],
            "estimated_probabilities": probs,
            "highlights": highlights,
        },
        "previous": previous,
    }


def _build_mood_section(conn: sqlite3.Connection, student_id: str) -> dict[str, Any]:
    rows = conn.execute(
        """
        SELECT entry_date, mood_score, emotions, note
        FROM mood_entries
        WHERE student_id = ?
        ORDER BY entry_date DESC, id DESC
        LIMIT ?;
        """,
        (student_id, MAX_MOOD_ENTRIES),
    ).fetchall()
    if not rows:
        return {"available": False}

    scores = [int(r["mood_score"]) for r in rows]
    emotion_counter: Counter[str] = Counter()
    entries = []
    for r in rows:
        tags = json.loads(r["emotions"])
        emotion_counter.update(tags)
        note_text = (r["note"] or "").strip()
        if len(note_text) > MAX_MOOD_NOTE_CHARS:
            note_text = note_text[:MAX_MOOD_NOTE_CHARS].rstrip() + "..."
        entries.append(
            {
                "date": r["entry_date"],
                "score": int(r["mood_score"]),
                "emotions": tags,
                "note": note_text,
            }
        )

    trend = "insufficient_data"
    if len(scores) >= 4:
        mid = len(scores) // 2
        recent_avg = sum(scores[:mid]) / mid
        earlier_avg = sum(scores[mid:]) / (len(scores) - mid)
        if recent_avg - earlier_avg >= 0.75:
            trend = "improving"
        elif earlier_avg - recent_avg >= 0.75:
            trend = "declining"
        else:
            trend = "steady"

    return {
        "available": True,
        "count": len(entries),
        "average_score": round(sum(scores) / len(scores), 1),
        "min_score": min(scores),
        "max_score": max(scores),
        "trend": trend,
        "top_emotions": [name for name, _ in emotion_counter.most_common(4)],
        "recent_entries": entries[:7],
    }


def _build_journal_section(conn: sqlite3.Connection, student_id: str) -> dict[str, Any]:
    rows = conn.execute(
        """
        SELECT created_at, title, content, emotions
        FROM journal_entries
        WHERE student_id = ?
        ORDER BY id DESC
        LIMIT ?;
        """,
        (student_id, MAX_JOURNAL_ENTRIES),
    ).fetchall()
    if not rows:
        return {"available": False, "consented": True}

    entries = []
    for r in rows:
        excerpt = (r["content"] or "").strip()
        if len(excerpt) > MAX_JOURNAL_EXCERPT_CHARS:
            excerpt = excerpt[:MAX_JOURNAL_EXCERPT_CHARS].rstrip() + "..."
        entries.append(
            {
                "date": _short_date(r["created_at"]),
                "title": r["title"],
                "emotions": json.loads(r["emotions"]),
                "excerpt": excerpt,
            }
        )
    return {"available": True, "consented": True, "entries": entries}


def compute_assessment_recommendations(
    message: str,
    context: dict[str, Any],
) -> list[dict[str, str]]:
    """Determine gentle, non-repetitive PHQ-9 / GAD-7 screening suggestions."""
    wants_phq9 = any(p.search(message) for p in _DEPRESSIVE_PATTERNS)
    wants_gad7 = any(p.search(message) for p in _ANXIETY_PATTERNS)
    if not wants_phq9 and not wants_gad7:
        return []

    recommendations: list[dict[str, str]] = []
    phq9_info = context.get("phq9", {})
    gad7_info = context.get("gad7", {})

    if wants_phq9:
        recent = bool(phq9_info.get("available") and phq9_info.get("latest", {}).get("is_recent"))
        if not recent:
            recommendations.append(
                {
                    "type": "phq9",
                    "name": "PHQ-9",
                    "route": "/phq-9",
                    "reason": (
                        "An earlier PHQ-9 exists but is older than two weeks."
                        if phq9_info.get("available")
                        else "You haven't saved a PHQ-9 check-in yet."
                    ),
                }
            )

    if wants_gad7:
        recent = bool(gad7_info.get("available") and gad7_info.get("latest", {}).get("is_recent"))
        if not recent:
            recommendations.append(
                {
                    "type": "gad7",
                    "name": "GAD-7",
                    "route": "/gad-7",
                    "reason": (
                        "An earlier GAD-7 exists but is older than two weeks."
                        if gad7_info.get("available")
                        else "You haven't saved a GAD-7 check-in yet."
                    ),
                }
            )

    return recommendations


def build_personalized_context(student_id: str, message: str = "") -> dict[str, Any]:
    """Retrieve consented, authoritative student records strictly for student_id."""
    prefs = get_ai_preferences(student_id)
    context: dict[str, Any] = {
        "preferences": {
            "share_phq9": prefs["share_phq9"],
            "share_gad7": prefs["share_gad7"],
            "share_workplace": prefs["share_workplace"],
            "share_moods": prefs["share_moods"],
            "share_journal": prefs["share_journal"],
        },
        "active_sources": [],
        "phq9": {"available": False, "shared": prefs["share_phq9"]},
        "gad7": {"available": False, "shared": prefs["share_gad7"]},
        "workplace_survey": {"available": False, "shared": prefs["share_workplace"]},
        "moods": {"available": False, "shared": prefs["share_moods"]},
        "journal": {
            "available": False,
            "shared": prefs["share_journal"],
            "consented": prefs["share_journal"],
        },
        "recommendations": [],
    }

    try:
        conn = get_db()
    except Exception:
        logger.warning("Database unavailable while assembling AI context.")
        return context

    # Check consent BEFORE querying each sensitive table (data minimization).
    if prefs["share_phq9"]:
        try:
            phq9 = _build_screening_section(conn, student_id, "phq9", PHQ9_QUESTIONS)
            phq9["shared"] = True
            context["phq9"] = phq9
            if phq9["available"]:
                context["active_sources"].append("phq9")
        except Exception:
            logger.warning("Failed to retrieve PHQ-9 context for student.")

    if prefs["share_gad7"]:
        try:
            gad7 = _build_screening_section(conn, student_id, "gad7", GAD7_QUESTIONS)
            gad7["shared"] = True
            context["gad7"] = gad7
            if gad7["available"]:
                context["active_sources"].append("gad7")
        except Exception:
            logger.warning("Failed to retrieve GAD-7 context for student.")

    if prefs["share_workplace"]:
        try:
            workplace = _build_workplace_section(conn, student_id)
            workplace["shared"] = True
            context["workplace_survey"] = workplace
            if workplace["available"]:
                context["active_sources"].append("workplace")
        except Exception:
            logger.warning("Failed to retrieve workplace survey context for student.")

    if prefs["share_moods"]:
        try:
            moods = _build_mood_section(conn, student_id)
            moods["shared"] = True
            context["moods"] = moods
            if moods["available"]:
                context["active_sources"].append("moods")
        except Exception:
            logger.warning("Failed to retrieve mood context for student.")

    # STRICT privacy gate: query journal_entries ONLY with explicit opt-in consent.
    if prefs["share_journal"] and prefs["journal_consent_at"]:
        try:
            journal = _build_journal_section(conn, student_id)
            journal["shared"] = True
            context["journal"] = journal
            if journal["available"]:
                context["active_sources"].append("journal")
        except Exception:
            logger.warning("Failed to retrieve consented journal context for student.")

    if message:
        context["recommendations"] = compute_assessment_recommendations(message, context)

    return context


def format_context_for_gemini(context: dict[str, Any]) -> str:
    """Serialize structured student context concisely for Gemini system_instruction."""
    lines: list[str] = [
        "=== AUTHORITATIVE STUDENT WELLNESS CONTEXT ===",
        "Use only the facts listed below. Never invent missing scores or records. "
        "Do NOT dump raw data or mention database tables, JSON, or technical fields.",
    ]

    # PHQ-9
    phq9 = context.get("phq9", {})
    if not phq9.get("shared"):
        lines.append("\nPHQ-9: Not shared by student preference.")
    elif not phq9.get("available"):
        lines.append("\nPHQ-9: Unavailable (no completed assessment saved).")
    else:
        lat = phq9["latest"]
        recency = "recent (<=14 days)" if lat["is_recent"] else f"OLDER ({lat['days_ago']} days ago — reflect earlier period only)"
        lines.append(
            f"\nPHQ-9 (Depression Screening — NOT a diagnosis): {lat['total_score']}/{lat['max_score']} "
            f"({lat['severity']}), completed {lat['date']} [{recency}]."
        )
        if lat.get("safety_flagged"):
            lines.append("  NOTE: Student previously endorsed PHQ-9 item 9 (self-harm thoughts). Be especially gentle and safety-aware.")
        elevated = [r for r in lat["responses"] if int(r["score"]) >= 1]
        if elevated:
            lines.append("  Non-zero item responses:")
            for r in elevated:
                lines.append(f"    - Q{r['number']} ({r['label']}, {r['score']}/3): {r['question']}")
        if phq9.get("previous"):
            prev_str = ", ".join(f"{p['date']}: {p['total_score']}/{p['max_score']} ({p['severity']})" for p in phq9["previous"])
            lines.append(f"  Earlier PHQ-9 results: {prev_str}")

    # GAD-7
    gad7 = context.get("gad7", {})
    if not gad7.get("shared"):
        lines.append("\nGAD-7: Not shared by student preference.")
    elif not gad7.get("available"):
        lines.append("\nGAD-7: Unavailable (no completed assessment saved).")
    else:
        lat = gad7["latest"]
        recency = "recent (<=14 days)" if lat["is_recent"] else f"OLDER ({lat['days_ago']} days ago — reflect earlier period only)"
        lines.append(
            f"\nGAD-7 (Anxiety Screening — NOT a diagnosis): {lat['total_score']}/{lat['max_score']} "
            f"({lat['severity']}), completed {lat['date']} [{recency}]."
        )
        elevated = [r for r in lat["responses"] if int(r["score"]) >= 1]
        if elevated:
            lines.append("  Non-zero item responses:")
            for r in elevated:
                lines.append(f"    - Q{r['number']} ({r['label']}, {r['score']}/3): {r['question']}")
        if gad7.get("previous"):
            prev_str = ", ".join(f"{p['date']}: {p['total_score']}/{p['max_score']} ({p['severity']})" for p in gad7["previous"])
            lines.append(f"  Earlier GAD-7 results: {prev_str}")

    # Workplace Survey
    ws = context.get("workplace_survey", {})
    if not ws.get("shared"):
        lines.append("\nWorkplace Survey: Not shared by student preference.")
    elif not ws.get("available"):
        lines.append("\nWorkplace Survey: Unavailable (no saved survey).")
    else:
        lat = ws["latest"]
        lines.append(
            f"\nWorkplace Survey (OSMI 2014 historical treatment-seeking pattern ONLY — NOT a diagnosis or clinical screening): "
            f"completed {lat['date']}, historical pattern category '{lat['pattern_category']}'."
        )
        if lat.get("highlights"):
            pairs = ", ".join(f"{k}={v}" for k, v in lat["highlights"].items())
            lines.append(f"  Key survey answers: {pairs}")

    # Mood Tracker
    moods = context.get("moods", {})
    if not moods.get("shared"):
        lines.append("\nMood History: Not shared by student preference.")
    elif not moods.get("available"):
        lines.append("\nMood History: Unavailable (no saved mood entries).")
    else:
        lines.append(
            f"\nMood History ({moods['count']} recent entries): average {moods['average_score']}/10, "
            f"range {moods['min_score']}-{moods['max_score']}, trend: {moods['trend']}, "
            f"frequent emotions: {', '.join(moods['top_emotions']) or 'none'}."
        )
        for e in moods["recent_entries"][:5]:
            emo = ", ".join(e["emotions"]) if e["emotions"] else "unspecified"
            note_part = f" | note: {e['note']}" if e["note"] else ""
            lines.append(f"  - {e['date']}: {e['score']}/10 ({emo}){note_part}")

    # Journal (strictly consent-gated)
    journal = context.get("journal", {})
    if not journal.get("consented"):
        lines.append("\nPrivate Journal: Disabled (student has NOT consented to share journal entries).")
    elif not journal.get("available"):
        lines.append("\nPrivate Journal: Consented, no entries saved yet.")
    else:
        lines.append(f"\nPrivate Journal (explicitly consented, {len(journal['entries'])} recent entries):")
        for e in journal["entries"]:
            emo = ", ".join(e["emotions"]) if e["emotions"] else "none"
            lines.append(f"  - {e['date']} \"{e['title']}\" [{emo}]: {e['excerpt']}")

    # Gentle screening suggestion hints
    recs = context.get("recommendations", [])
    if recs:
        rec_text = "; ".join(f"{r['name']} ({r['route']} — {r['reason']})" for r in recs)
        lines.append(
            "\nGentle optional screening note (mention warmly ONLY if natural; never pressure): "
            + rec_text
        )

    lines.append("=== END CONTEXT ===")
    return "\n".join(lines)
