import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Calendar,
  ChevronDown,
  ChevronUp,
  History,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { FIELD_LABEL_MAP } from "../config/assessmentSchema";
import {
  SCREENING_DEFINITIONS,
  SCREENING_RESPONSE_OPTIONS,
} from "../config/screeningDefinitions";
import {
  BREATHING_EXERCISES,
  EMOTION_LABEL_MAP,
  MOOD_SCALE_LABELS,
} from "../config/wellnessConfig";
import {
  deleteAssessmentById,
  deleteBreathingSessionById,
  deleteJournalEntryById,
  deleteMoodEntryById,
  deleteScreeningById,
  fetchAssessments,
  fetchBreathingSessions,
  fetchJournalEntries,
  fetchMoodEntries,
  fetchScreenings,
} from "../services/api";
import ConfirmDeleteButton from "../components/ConfirmDeleteButton";
import EmptyState from "../components/EmptyState";
import NotificationToast from "../components/NotificationToast";
import PageHeader from "../components/PageHeader";
import SafetySupportCard from "../components/SafetySupportCard";
import { SkeletonCard } from "../components/SkeletonCard";
import StatusAlert from "../components/StatusAlert";

function formatTimestamp(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function getOptionText(score) {
  const match = SCREENING_RESPONSE_OPTIONS.find((opt) => opt.value === score);
  return match ? `${score} — ${match.label}` : String(score);
}

export default function HistoryPage() {
  const [activeTab, setActiveTab] = useState("screenings");
  const [screenings, setScreenings] = useState([]);
  const [moods, setMoods] = useState([]);
  const [journal, setJournal] = useState([]);
  const [breathing, setBreathing] = useState([]);
  const [assessments, setAssessments] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);
  const [expandedKey, setExpandedKey] = useState(null);
  const [deletingKey, setDeletingKey] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [sRes, mRes, jRes, bRes, aRes] = await Promise.all([
        fetchScreenings(),
        fetchMoodEntries("all"),
        fetchJournalEntries(),
        fetchBreathingSessions(),
        fetchAssessments(),
      ]);
      setScreenings(Array.isArray(sRes?.screenings) ? sRes.screenings : []);
      setMoods(Array.isArray(mRes?.moods) ? mRes.moods : []);
      setJournal(Array.isArray(jRes?.entries) ? jRes.entries : []);
      setBreathing(Array.isArray(bRes?.sessions) ? bRes.sessions : []);
      setAssessments(Array.isArray(aRes?.assessments) ? aRes.assessments : []);
    } catch (err) {
      setError(err.message || "Could not load your saved history.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function removeItem(key, fn, label) {
    setDeletingKey(key);
    setError("");
    try {
      await fn();
      if (expandedKey === key) setExpandedKey(null);
      setToast({ variant: "success", message: `${label} deleted.` });
      await loadAll();
    } catch (err) {
      setError(err.message || `Could not delete ${label.toLowerCase()}.`);
    } finally {
      setDeletingKey(null);
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="History & Progress"
        description="Review or remove any assessment, mood entry, journal note, or breathing session you chose to save."
        actions={
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadAll} disabled={loading}>
            <RefreshCw size={14} className={loading ? "spinner" : ""} aria-hidden="true" />
            Refresh
          </button>
        }
      />

      {error && <StatusAlert variant="error" message={error} />}

      <div className="tab-bar" role="tablist" aria-label="History categories">
        {[
          { id: "screenings", label: `Assessments (${screenings.length})` },
          { id: "moods", label: `Mood (${moods.length})` },
          { id: "journal", label: `Journal (${journal.length})` },
          { id: "breathing", label: `Breathing (${breathing.length})` },
          { id: "workplace", label: `Workplace Survey (${assessments.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`tab-btn${activeTab === tab.id ? " active" : ""}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="record-list">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : activeTab === "screenings" ? (
        screenings.length === 0 ? (
          <EmptyState
            icon={History}
            title="No saved assessments yet"
            description="Complete a PHQ-9 or GAD-7 check-in and opt in to save it to your progress timeline."
            actions={
              <>
                <Link to="/phq-9" className="btn btn-primary btn-sm">Start PHQ-9</Link>
                <Link to="/gad-7" className="btn btn-secondary btn-sm">Start GAD-7</Link>
              </>
            }
          />
        ) : (
          <div className="record-list">
            {screenings.map((record) => {
              const key = `screening-${record.id}`;
              const expanded = expandedKey === key;
              const def = SCREENING_DEFINITIONS[record.screening_type];
              const pct = record.max_score > 0 ? Math.round((record.total_score / record.max_score) * 100) : 0;
              return (
                <article key={key} className="card">
                  <div className="record-header">
                    <div>
                      <div className="record-title-row">
                        <strong>{record.name}</strong>
                        <span className="badge badge-lavender">{record.total_score} / {record.max_score}</span>
                        <span className={`badge ${record.safety_flagged ? "badge-danger" : "badge-neutral"}`}>
                          {record.severity}
                        </span>
                        {record.safety_flagged && (
                          <span className="badge badge-danger">
                            <ShieldAlert size={13} aria-hidden="true" />
                            Safety support noted
                          </span>
                        )}
                      </div>
                      <span className="record-meta">
                        <Calendar size={13} aria-hidden="true" />
                        {formatTimestamp(record.created_at)}
                      </span>
                    </div>
                    <div className="record-actions">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setExpandedKey(expanded ? null : key)}
                      >
                        {expanded ? <>Hide <ChevronUp size={14} /></> : <>Details <ChevronDown size={14} /></>}
                      </button>
                      <ConfirmDeleteButton
                        onConfirm={() => removeItem(key, () => deleteScreeningById(record.id), `${record.name} record`)}
                        loading={deletingKey === key}
                        itemName={`this ${record.name} record`}
                      />
                    </div>
                  </div>
                  <div className="progress-track" style={{ marginTop: "0.85rem" }}>
                    <div
                      className={`progress-fill ${record.safety_flagged ? "danger" : ""}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  {expanded && (
                    <div style={{ marginTop: "1rem", display: "flex", flexDirection: "column", gap: "0.9rem" }}>
                      {record.safety_flagged && (
                        <SafetySupportCard urgent resources={record.safety_resources} />
                      )}
                      <div className="answers-grid" style={{ marginTop: 0 }}>
                        {(record.answers || []).map((val, idx) => (
                          <div key={idx} className="answer-item">
                            <span className="answer-q">
                              {idx + 1}. {def?.questions[idx] || `Question ${idx + 1}`}
                            </span>
                            <span className="answer-a">{getOptionText(val)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )
      ) : activeTab === "moods" ? (
        moods.length === 0 ? (
          <EmptyState
            icon={History}
            title="No mood entries yet"
            description="Your daily mood logs will appear here once saved."
            actions={<Link to="/mood" className="btn btn-primary btn-sm">Open Mood Tracker</Link>}
          />
        ) : (
          <div className="record-list">
            {moods.map((m) => (
              <article key={m.id} className="card">
                <div className="record-header">
                  <div>
                    <div className="record-title-row">
                      <span className="badge badge-lavender">{m.mood_score}/10 · {MOOD_SCALE_LABELS[m.mood_score]}</span>
                      <span className="record-meta" style={{ marginTop: 0 }}>{m.entry_date}</span>
                    </div>
                    <div className="tag-row">
                      {m.emotions.map((t) => <span key={t} className="badge badge-neutral">{EMOTION_LABEL_MAP[t] || t}</span>)}
                    </div>
                    {m.note && <p style={{ marginTop: "0.55rem", fontSize: "0.9rem", color: "var(--text-secondary)" }}>{m.note}</p>}
                  </div>
                  <ConfirmDeleteButton
                    onConfirm={() => removeItem(`mood-${m.id}`, () => deleteMoodEntryById(m.id), "Mood entry")}
                    loading={deletingKey === `mood-${m.id}`}
                    itemName="this mood entry"
                  />
                </div>
              </article>
            ))}
          </div>
        )
      ) : activeTab === "journal" ? (
        journal.length === 0 ? (
          <EmptyState
            icon={History}
            title="No journal entries yet"
            description="Write a reflection in the Journal to see it here."
            actions={<Link to="/journal" className="btn btn-primary btn-sm">Open Journal</Link>}
          />
        ) : (
          <div className="record-list">
            {journal.map((entry) => (
              <article key={entry.id} className="card">
                <div className="record-header">
                  <div>
                    <h3 style={{ fontSize: "1.02rem" }}>{entry.title}</h3>
                    <span className="record-meta">{formatTimestamp(entry.created_at)}</span>
                  </div>
                  <ConfirmDeleteButton
                    onConfirm={() => removeItem(`journal-${entry.id}`, () => deleteJournalEntryById(entry.id), "Journal entry")}
                    loading={deletingKey === `journal-${entry.id}`}
                    itemName={`"${entry.title}"`}
                  />
                </div>
                <p style={{ marginTop: "0.65rem", fontSize: "0.9rem", color: "var(--text-secondary)", whiteSpace: "pre-wrap" }}>
                  {entry.content}
                </p>
              </article>
            ))}
          </div>
        )
      ) : activeTab === "breathing" ? (
        breathing.length === 0 ? (
          <EmptyState
            icon={History}
            title="No saved breathing sessions yet"
            description="Complete a guided breathing session to track your calm practice."
            actions={<Link to="/breathing" className="btn btn-primary btn-sm">Start Breathing</Link>}
          />
        ) : (
          <div className="record-list">
            {breathing.map((item) => {
              const ex = BREATHING_EXERCISES[item.exercise_type];
              return (
                <article key={item.id} className="card">
                  <div className="record-header">
                    <div className="record-title-row">
                      <strong>{ex ? ex.name : item.exercise_type}</strong>
                      <span className="badge badge-mint">{item.cycles_completed} cycles</span>
                      <span className="badge badge-neutral">{item.duration_seconds}s</span>
                      <span className="record-meta" style={{ marginTop: 0 }}>{formatTimestamp(item.created_at)}</span>
                    </div>
                    <ConfirmDeleteButton
                      onConfirm={() => removeItem(`breath-${item.id}`, () => deleteBreathingSessionById(item.id), "Breathing session")}
                      loading={deletingKey === `breath-${item.id}`}
                      itemName="this breathing session"
                    />
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : assessments.length === 0 ? (
        <EmptyState
          icon={History}
          title="No workplace survey records yet"
          description="Optional workplace wellness survey results appear here only when you choose to save them."
          actions={
            <Link to="/assessment" className="btn btn-primary btn-sm">
              Take Survey <ArrowRight size={14} />
            </Link>
          }
        />
      ) : (
        <div className="record-list">
          {assessments.map((record) => {
            const key = `assess-${record.id}`;
            const expanded = expandedKey === key;
            const probs = Object.entries(record.estimated_probabilities || {});
            return (
              <article key={key} className="card">
                <div className="record-header">
                  <div>
                    <div className="record-title-row">
                      <strong>Workplace Survey</strong>
                      <span className="badge badge-lavender">Result: {record.predicted_category}</span>
                    </div>
                    <span className="record-meta">{formatTimestamp(record.created_at)}</span>
                  </div>
                  <div className="record-actions">
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setExpandedKey(expanded ? null : key)}>
                      {expanded ? <>Hide <ChevronUp size={14} /></> : <>Details <ChevronDown size={14} /></>}
                    </button>
                    <ConfirmDeleteButton
                      onConfirm={() => removeItem(key, () => deleteAssessmentById(record.id), "Survey record")}
                      loading={deletingKey === key}
                      itemName="this survey record"
                    />
                  </div>
                </div>
                {probs.length > 0 && (
                  <div className="mini-bars">
                    {probs.map(([label, value]) => {
                      const pct = Math.max(0, Math.min(100, Number(value) * 100));
                      return (
                        <div key={label}>
                          <div className="mini-bar-label">
                            <span>{label}</span>
                            <span>{pct.toFixed(1)}%</span>
                          </div>
                          <div className="progress-track">
                            <div
                              className={`progress-fill ${label === "Yes" ? "" : "mint"}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                {expanded && (
                  <div className="answers-grid">
                    {Object.entries(record.assessment_data || {}).map(([k, v]) => (
                      <div key={k} className="answer-item">
                        <span className="answer-q">{FIELD_LABEL_MAP[k] || k}</span>
                        <span className="answer-a">{v === null || v === "" ? "Not provided" : String(v)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <NotificationToast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
