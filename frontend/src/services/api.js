/**
 * API client helper for the Mental Health Care backend.
 */

const DEFAULT_API_BASE = "http://127.0.0.1:5000";

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE
).replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(message, status = 0, payload = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

let activeAuthToken = null;

export function setAuthToken(token) {
  activeAuthToken = token ? String(token).trim() : null;
}

export function getAuthToken() {
  return activeAuthToken;
}

async function request(path, options = {}) {
  const url = `${API_BASE_URL}${path}`;
  const headers = {
    Accept: "application/json",
    ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(activeAuthToken ? { Authorization: `Bearer ${activeAuthToken}` } : {}),
    ...(options.headers || {}),
  };

  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      `Unable to connect to the backend API at ${API_BASE_URL}. Please ensure the Flask server is running.`,
      0
    );
  }

  let data = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const message =
      (data && (data.message || data.error)) ||
      `Request failed with status ${response.status}.`;
    throw new ApiError(message, response.status, data);
  }

  return data;
}

export function checkHealth() {
  return request("/api/health", { method: "GET" });
}

export function runPrediction(assessmentData) {
  return request("/api/predict", {
    method: "POST",
    body: JSON.stringify(assessmentData),
  });
}

export function saveAssessment({
  consent,
  assessmentData,
  predictedCategory,
  estimatedProbabilities,
  modelVersion,
}) {
  return request("/api/assessments", {
    method: "POST",
    body: JSON.stringify({
      consent,
      assessment_data: assessmentData,
      predicted_category: predictedCategory,
      estimated_probabilities: estimatedProbabilities,
      model_version: modelVersion,
    }),
  });
}

export function fetchAssessments(limit) {
  const query = limit ? `?limit=${encodeURIComponent(limit)}` : "";
  return request(`/api/assessments${query}`, { method: "GET" });
}

export function deleteAssessmentById(id) {
  return request(`/api/assessments/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function fetchScreeningQuestions(screeningType) {
  return request(`/api/screenings/questions/${encodeURIComponent(screeningType)}`, {
    method: "GET",
  });
}

export function scoreScreening(screeningType, answers) {
  return request(`/api/screenings/${encodeURIComponent(screeningType)}/score`, {
    method: "POST",
    body: JSON.stringify({ answers }),
  });
}

export function saveScreening({ consent, screeningType, answers }) {
  return request("/api/screenings", {
    method: "POST",
    body: JSON.stringify({
      consent,
      screening_type: screeningType,
      answers,
    }),
  });
}

export function fetchScreenings({ type, limit } = {}) {
  const params = new URLSearchParams();
  if (type) params.set("type", type);
  if (limit) params.set("limit", String(limit));
  const query = params.toString() ? `?${params.toString()}` : "";
  return request(`/api/screenings${query}`, { method: "GET" });
}

export function deleteScreeningById(id) {
  return request(`/api/screenings/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function fetchChatStatus() {
  return request("/api/chat/status", { method: "GET" });
}

export function sendChatMessage({ message, history = [], location = "" }) {
  const body = { message, history };
  if (location) {
    body.location = location;
  }
  return request("/api/chat", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

// ---------------------------------------------------------------------------
// Personal Wellness: Mood Tracker, Private Journal, Breathing & Summary
// ---------------------------------------------------------------------------
export function fetchWellnessSummary() {
  return request("/api/wellness/summary", { method: "GET" });
}

export function createMoodEntry({ consent, entryDate, moodScore, emotions, note }) {
  return request("/api/moods", {
    method: "POST",
    body: JSON.stringify({
      consent,
      entry_date: entryDate,
      mood_score: moodScore,
      emotions,
      note: note || "",
    }),
  });
}

export function fetchMoodEntries(range = "week") {
  return request(`/api/moods?range=${encodeURIComponent(range)}`, {
    method: "GET",
  });
}

export function deleteMoodEntryById(id) {
  return request(`/api/moods/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function createJournalEntry({ consent, title, content, emotions }) {
  return request("/api/journal", {
    method: "POST",
    body: JSON.stringify({ consent, title, content, emotions }),
  });
}

export function updateJournalEntry(id, { consent, title, content, emotions }) {
  return request(`/api/journal/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify({ consent, title, content, emotions }),
  });
}

export function fetchJournalEntries({ search = "", emotion = "", limit } = {}) {
  const params = new URLSearchParams();
  if (search.trim()) params.set("search", search.trim());
  if (emotion) params.set("emotion", emotion);
  if (limit) params.set("limit", String(limit));
  const query = params.toString() ? `?${params.toString()}` : "";
  return request(`/api/journal${query}`, { method: "GET" });
}

export function deleteJournalEntryById(id) {
  return request(`/api/journal/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function saveBreathingSession({
  consent,
  exerciseType,
  durationSeconds,
  cyclesCompleted,
}) {
  return request("/api/breathing", {
    method: "POST",
    body: JSON.stringify({
      consent,
      exercise_type: exerciseType,
      duration_seconds: durationSeconds,
      cycles_completed: cyclesCompleted,
    }),
  });
}

export function fetchBreathingSessions(limit) {
  const query = limit ? `?limit=${encodeURIComponent(limit)}` : "";
  return request(`/api/breathing${query}`, { method: "GET" });
}

export function deleteBreathingSessionById(id) {
  return request(`/api/breathing/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

// ---------------------------------------------------------------------------
// AI Personalization Privacy, Data Deletion & Student Auth
// ---------------------------------------------------------------------------
export function fetchAiPrivacy() {
  return request("/api/ai-privacy", { method: "GET" });
}

export function updateAiPrivacy(payload) {
  return request("/api/ai-privacy", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function deleteAllMyData() {
  return request("/api/my-data", { method: "DELETE" });
}

export function registerStudent({ email, displayName, password }) {
  return request("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, display_name: displayName, password }),
  });
}

export function loginStudent({ email, password }) {
  return request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function logoutStudent() {
  return request("/api/auth/logout", { method: "POST" });
}

export function fetchCurrentStudent() {
  return request("/api/auth/me", { method: "GET" });
}
