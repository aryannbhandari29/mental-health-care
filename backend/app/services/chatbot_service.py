"""Gemini AI mental wellness chatbot service with safety-first guardrails.

Privacy & Safety Design:
    - Conversations are NOT stored in SQLite automatically.
    - PHQ-9/GAD-7 answers and workplace assessment records are NEVER accepted or
      forwarded to Gemini.
    - Private message contents are NEVER logged.
    - API credentials stay strictly on the backend via GEMINI_API_KEY.
    - Self-harm and suicide-related expressions trigger immediate safety support
      BEFORE any external API call is made.
"""

from __future__ import annotations

import re
from collections.abc import Callable
from typing import Any

from google import genai
from google.genai import errors as genai_errors
from google.genai import types

ALLOWED_CHAT_FIELDS = frozenset({"message", "history", "location"})
ALLOWED_HISTORY_FIELDS = frozenset({"role", "content"})
VALID_ROLES = frozenset({"user", "assistant"})

SYSTEM_INSTRUCTION = """You are a warm, empathetic, non-judgmental AI mental wellness companion inside the Mental Health Care web app.

How to personalize and respond:
- Use the AUTHORITATIVE STUDENT WELLNESS CONTEXT block below (when provided) to understand the student's journey, including PHQ-9 and GAD-7 screening totals, individual item responses where relevant, mood history and trends, workplace survey context, and explicitly consented journal reflections.
- Maintain continuity with the recent conversation history. Do not repeatedly ask for information the student already shared.
- Be kind, calm, respectful, and concise. Validate feelings without being dramatic or repetitive.
- When context is marked as "OLDER", clearly note that it reflects an earlier period rather than assuming it describes how the student feels today.
- When a category is "Unavailable" or "Not shared", do NOT invent or assume scores, moods, or journal entries.
- Treat the OSMI 2014 Workplace Survey strictly as a historical treatment-seeking pattern estimate — NEVER as a clinical diagnosis or equivalent to PHQ-9 or GAD-7.
- Offer practical, gentle coping strategies when helpful (grounding techniques like 5-4-3-2-1, box breathing at /breathing, reflective journaling at /journal, mood check-ins at /mood, breaking tasks into small steps, or reaching out to trusted people).
- If the context includes a gentle optional screening note (e.g. PHQ-9 at /phq-9 or GAD-7 at /gad-7), you may softly mention it ONLY when natural and supportive. Never pressure the student, never suggest screenings for casual everyday stress, and never repeatedly ask them to retake a recently completed screening.
- Do NOT expose raw database records, JSON, table names, or unnecessary technical details in your response.

Strict clinical & safety boundaries (always follow):
- NEVER claim to be a therapist, psychologist, counselor, doctor, or medical professional. Be clear you are an AI wellness companion.
- NEVER diagnose any mental health or medical condition, and never state that a PHQ-9, GAD-7, or workplace survey score proves a medical condition.
- NEVER prescribe, recommend, or suggest changing any medication or dosage.
- Encourage professional human support when symptoms are persistent, elevated, or affecting daily life.
- NEVER act as an emergency service. If a user expresses thoughts of self-harm, suicide, or feeling unsafe, respond with warmth and immediately urge them to contact local emergency services, a trusted person, or a free confidential crisis helpline.
- Do not ask for personally identifying details (full name, address, phone number, etc.).
"""

SELF_HARM_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(
        r"\b(kill(?:ing)?|harm(?:ing)?|hurt(?:ing)?|cut(?:ting)?|injur(?:e|ing)|end(?:ing)?)\s+(my\s*self|my\s+life|me)\b",
        re.IGNORECASE,
    ),
    re.compile(r"\bsuicid(e|al)\b", re.IGNORECASE),
    re.compile(r"\bself[- ]?harm(ing)?\b", re.IGNORECASE),
    re.compile(
        r"\b(better\s+off\s+dead|want\s+to\s+die|wanna\s+die|feel\s+like\s+dying|wish\s+i\s+were\s+dead|wish\s+i\s+was\s+dead)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(don'?t\s+want\s+to\s+(live|be\s+alive|wake\s+up)|no\s+reason\s+to\s+live)\b",
        re.IGNORECASE,
    ),
    re.compile(r"\b(take\s+my\s+own\s+life|end\s+it\s+all|ending\s+it\s+all)\b", re.IGNORECASE),
    re.compile(r"\boverdos(e|ing)\s+(on|myself|my\s+self)\b", re.IGNORECASE),
)

CRISIS_RESOURCES_BY_REGION: dict[str, dict[str, str]] = {
    "india": {
        "region": "India — Tele-MANAS / Kiran",
        "contact": "14416 or 1-800-891-4416",
        "details": "24/7, free, confidential national mental health helpline.",
    },
    "us": {
        "region": "United States — 988 Suicide & Crisis Lifeline",
        "contact": "Call or text 988",
        "details": "24/7, free, confidential support (emergency: 911).",
    },
    "canada": {
        "region": "Canada — 988 Suicide Crisis Helpline",
        "contact": "Call or text 988",
        "details": "24/7, free, confidential support (emergency: 911).",
    },
    "uk": {
        "region": "United Kingdom — NHS 111 / Samaritans",
        "contact": "111 or 116 123",
        "details": "24/7 confidential support (emergency: 999).",
    },
    "international": {
        "region": "International Directory",
        "contact": "https://findahelpline.com/",
        "details": "Find free, confidential crisis support in your country.",
    },
}

LOCATION_ALIASES: dict[str, str] = {
    "in": "india",
    "india": "india",
    "us": "us",
    "usa": "us",
    "united states": "us",
    "ca": "canada",
    "canada": "canada",
    "uk": "uk",
    "gb": "uk",
    "united kingdom": "uk",
}


class ChatbotServiceError(Exception):
    """Base exception for chatbot service errors."""


class ChatbotValidationError(ChatbotServiceError):
    """Raised when chat request payload fails validation."""


class ChatbotConfigError(ChatbotServiceError):
    """Raised when GEMINI_API_KEY is missing or empty."""


class ChatbotRateLimitError(ChatbotServiceError):
    """Raised when Gemini API returns a rate-limit error."""


class ChatbotTimeoutError(ChatbotServiceError):
    """Raised when Gemini API request times out."""


class ChatbotUpstreamError(ChatbotServiceError):
    """Raised when Gemini API returns an error or empty response."""


def _normalize_location(raw_location: Any) -> str | None:
    """Normalize optional user-supplied region string for crisis resource ordering."""
    if raw_location is None:
        return None
    if not isinstance(raw_location, str):
        raise ChatbotValidationError("'location' must be a string.")
    cleaned = raw_location.strip().lower()
    if not cleaned:
        return None
    if len(cleaned) > 64:
        raise ChatbotValidationError("'location' must be at most 64 characters.")
    return LOCATION_ALIASES.get(cleaned)


def get_crisis_resources(location_key: str | None = None) -> list[dict[str, str]]:
    """Return crisis resources prioritizing the user's location when known."""
    ordered_keys: list[str] = []
    if location_key and location_key in CRISIS_RESOURCES_BY_REGION:
        ordered_keys.append(location_key)

    for key in ("india", "us", "canada", "uk", "international"):
        if key not in ordered_keys:
            ordered_keys.append(key)

    return [CRISIS_RESOURCES_BY_REGION[key] for key in ordered_keys[:4]]


def detect_self_harm_risk(message: str) -> bool:
    """Detect explicit self-harm or suicide-related expressions."""
    return any(pattern.search(message) for pattern in SELF_HARM_PATTERNS)


def build_safety_reply(location_key: str | None) -> tuple[str, list[dict[str, str]]]:
    """Build a compassionate immediate safety-support response."""
    resources = get_crisis_resources(location_key)
    top_resource = resources[0]
    if location_key and top_resource["region"] != CRISIS_RESOURCES_BY_REGION["international"]["region"]:
        local_line = f"In your area, you can reach {top_resource['region']} at {top_resource['contact']}."
    else:
        local_line = (
            "Please reach out to a free, confidential crisis helpline in your country "
            "or contact your local emergency services."
        )

    reply = (
        "I'm really glad you told me this, and I'm sorry you're carrying so much right now. "
        "Your safety matters, and you do not have to face this alone.\n\n"
        "Because I am an AI wellness assistant and not an emergency service or a licensed "
        "professional, please connect right away with a real person who can support you — "
        "a trusted friend, family member, healthcare professional, or a crisis helpline.\n\n"
        f"{local_line} You can also view the helpline options listed below. "
        "If you feel in immediate danger, please call your local emergency number immediately."
    )
    return reply, resources


def _validate_request(
    payload: Any,
    *,
    max_message_length: int,
    max_history_messages: int,
    max_total_history_chars: int,
) -> tuple[str, list[dict[str, str]], str | None]:
    """Validate chat message, conversation history, and optional location."""
    if not isinstance(payload, dict):
        raise ChatbotValidationError("Request body must be a JSON object.")

    unexpected = sorted(set(payload.keys()) - ALLOWED_CHAT_FIELDS)
    if unexpected:
        raise ChatbotValidationError(
            f"Unexpected field(s): {', '.join(unexpected)}. "
            "Do not send assessment or personal records to the chatbot."
        )

    raw_message = payload.get("message")
    if not isinstance(raw_message, str):
        raise ChatbotValidationError("'message' is required and must be a string.")
    message = raw_message.strip()
    if not message:
        raise ChatbotValidationError("'message' must not be empty.")
    if len(message) > max_message_length:
        raise ChatbotValidationError(
            f"'message' must be at most {max_message_length} characters."
        )

    raw_history = payload.get("history", [])
    if raw_history is None:
        raw_history = []
    if not isinstance(raw_history, list):
        raise ChatbotValidationError("'history' must be a list of messages.")
    if len(raw_history) > max_history_messages:
        raise ChatbotValidationError(
            f"'history' must contain at most {max_history_messages} messages."
        )

    history: list[dict[str, str]] = []
    total_chars = 0
    for index, item in enumerate(raw_history, start=1):
        if not isinstance(item, dict):
            raise ChatbotValidationError(f"History item {index} must be an object.")
        extra_keys = sorted(set(item.keys()) - ALLOWED_HISTORY_FIELDS)
        if extra_keys:
            raise ChatbotValidationError(
                f"History item {index} contains unexpected field(s): {', '.join(extra_keys)}."
            )
        role = item.get("role")
        content = item.get("content")
        if role not in VALID_ROLES:
            raise ChatbotValidationError(
                f"History item {index} 'role' must be 'user' or 'assistant'."
            )
        if not isinstance(content, str) or not content.strip():
            raise ChatbotValidationError(
                f"History item {index} 'content' must be a non-empty string."
            )
        cleaned_content = content.strip()
        if len(cleaned_content) > max_message_length:
            raise ChatbotValidationError(
                f"History item {index} 'content' exceeds {max_message_length} characters."
            )
        total_chars += len(cleaned_content)
        if total_chars > max_total_history_chars:
            raise ChatbotValidationError(
                f"Combined conversation history exceeds {max_total_history_chars} characters."
            )
        history.append({"role": role, "content": cleaned_content})

    location_key = _normalize_location(payload.get("location"))
    return message, history, location_key


def _default_client_factory(api_key: str, timeout_seconds: float) -> Any:
    """Create the official Google Gen AI SDK client."""
    timeout_ms = max(1000, int(timeout_seconds * 1000))
    return genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(timeout=timeout_ms),
    )


def _classify_upstream_error(exc: Exception) -> ChatbotServiceError:
    """Map Gemini / HTTP errors into safe, user-friendly service exceptions."""
    if isinstance(exc, TimeoutError):
        return ChatbotTimeoutError(
            "The AI service took too long to respond. Please try again."
        )

    exc_name = type(exc).__name__.lower()
    exc_code = getattr(exc, "code", None)
    exc_status = str(getattr(exc, "status", "") or "").upper()
    exc_msg = str(exc).lower()

    if exc_code == 429 or "RESOURCE_EXHAUSTED" in exc_status or "rate limit" in exc_msg:
        return ChatbotRateLimitError(
            "The AI service is currently busy or rate-limited. Please wait a moment and try again."
        )

    if (
        exc_code == 504
        or "DEADLINE_EXCEEDED" in exc_status
        or "timeout" in exc_name
        or "timed out" in exc_msg
    ):
        return ChatbotTimeoutError(
            "The AI service took too long to respond. Please try again."
        )

    if isinstance(exc, genai_errors.APIError):
        return ChatbotUpstreamError(
            "Unable to generate an AI response right now. Please try again shortly."
        )

    return ChatbotUpstreamError(
        "Unable to generate an AI response right now. Please try again shortly."
    )


class ChatbotService:
    """Coordinates safety checks, validation, and Google Gemini calls."""

    def __init__(
        self,
        *,
        api_key: str | None,
        model: str,
        timeout_seconds: float = 25.0,
        max_message_length: int = 2000,
        max_history_messages: int = 20,
        max_total_history_chars: int = 16000,
        client_factory: Callable[[str, float], Any] | None = None,
    ) -> None:
        self.api_key = (api_key or "").strip() or None
        self.model = model
        self.timeout_seconds = timeout_seconds
        self.max_message_length = max_message_length
        self.max_history_messages = max_history_messages
        self.max_total_history_chars = max_total_history_chars
        self._client_factory = client_factory or _default_client_factory

    @property
    def is_configured(self) -> bool:
        """Return True if a non-empty GEMINI_API_KEY is configured."""
        return self.api_key is not None

    def get_status(self) -> dict[str, Any]:
        """Return safe configuration metadata without exposing any credentials."""
        return {
            "configured": self.is_configured,
            "model": self.model,
            "persisted": False,
        }

    def generate_reply(
        self,
        payload: Any,
        *,
        personalized_context: dict[str, Any] | None = None,
        context_provider: Callable[[str], dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        """Validate input, enforce safety guardrails, inject consented context, and query Gemini."""
        message, history, location_key = _validate_request(
            payload,
            max_message_length=self.max_message_length,
            max_history_messages=self.max_history_messages,
            max_total_history_chars=self.max_total_history_chars,
        )

        # Always prioritize immediate human safety support before DB context or Gemini.
        if detect_self_harm_risk(message):
            safety_reply, resources = build_safety_reply(location_key)
            return {
                "reply": safety_reply,
                "model": None,
                "safety_flagged": True,
                "safety_resources": resources,
                "source": "safety_guard",
                "ai_generated": False,
                "persisted": False,
                "context_used": [],
                "suggested_assessments": [],
            }

        if not self.api_key:
            raise ChatbotConfigError(
                "The AI chatbot is not configured on the server yet. "
                "Please set GEMINI_API_KEY in the backend environment."
            )

        resolved_context = personalized_context
        if resolved_context is None and context_provider is not None:
            resolved_context = context_provider(message)

        effective_instruction = SYSTEM_INSTRUCTION
        context_used: list[str] = []
        recommendations: list[dict[str, str]] = []
        if resolved_context is not None:
            from app.services.ai_context_service import format_context_for_gemini

            effective_instruction = (
                f"{SYSTEM_INSTRUCTION}\n\n{format_context_for_gemini(resolved_context)}"
            )
            context_used = list(resolved_context.get("active_sources") or [])
            recommendations = [
                {"type": r["type"], "name": r["name"], "route": r["route"]}
                for r in (resolved_context.get("recommendations") or [])
            ]

        contents: list[types.Content] = []
        for turn in history:
            gemini_role = "model" if turn["role"] == "assistant" else "user"
            contents.append(
                types.Content(
                    role=gemini_role,
                    parts=[types.Part.from_text(text=turn["content"])],
                )
            )
        contents.append(
            types.Content(
                role="user",
                parts=[types.Part.from_text(text=message)],
            )
        )

        config = types.GenerateContentConfig(
            system_instruction=effective_instruction,
            temperature=0.7,
            max_output_tokens=700,
        )

        try:
            client = self._client_factory(self.api_key, self.timeout_seconds)
            response = client.models.generate_content(
                model=self.model,
                contents=contents,
                config=config,
            )
        except Exception as exc:
            raise _classify_upstream_error(exc) from exc

        reply_text = (getattr(response, "text", None) or "").strip()
        if not reply_text:
            raise ChatbotUpstreamError(
                "The AI service returned an empty response. Please rephrase and try again."
            )

        return {
            "reply": reply_text,
            "model": self.model,
            "safety_flagged": False,
            "safety_resources": [],
            "source": "gemini",
            "ai_generated": True,
            "persisted": False,
            "context_used": context_used,
            "suggested_assessments": recommendations,
        }
