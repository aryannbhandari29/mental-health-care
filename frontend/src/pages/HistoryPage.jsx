import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Calendar,
  ChevronDown,
  ChevronUp,
  History,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { FIELD_LABEL_MAP } from "../config/assessmentSchema";
import {
  SCREENING_DEFINITIONS,
  SCREENING_RESPONSE_OPTIONS,
} from "../config/screeningDefinitions";
import {
  deleteAssessmentById,
  deleteScreeningById,
  fetchAssessments,
  fetchScreenings,
} from "../services/api";
import DisclaimerBanner from "../components/DisclaimerBanner";
import { SkeletonCard } from "../components/SkeletonCard";
import SafetySupportCard from "../components/SafetySupportCard";
import StatusAlert from "../components/StatusAlert";

function formatTimestamp(isoString) {
  if (!isoString) return "Unknown date";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function getOptionText(score) {
  const match = SCREENING_RESPONSE_OPTIONS.find((opt) => opt.value === score);
  return match ? `${score} — ${match.label}` : String(score);
}

export default function HistoryPage() {
  const [activeTab, setActiveTab] = useState("screenings");
  const [screeningFilter, setScreeningFilter] = useState("all");

  const [screenings, setScreenings] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [expandedKey, setExpandedKey] = useState(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState(null);
  const [deletingKey, setDeletingKey] = useState(null);

  const loadAllRecords = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [screeningData, assessmentData] = await Promise.all([
        fetchScreenings(),
        fetchAssessments(),
      ]);
      setScreenings(
        Array.isArray(screeningData?.screenings) ? screeningData.screenings : []
      );
      setAssessments(
        Array.isArray(assessmentData?.assessments)
          ? assessmentData.assessments
          : []
      );
    } catch (err) {
      setError(
        err.message || "Failed to load saved history from the backend API."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllRecords();
  }, [loadAllRecords]);

  async function handleDeleteAssessment(id) {
    const key = `assessment-${id}`;
    setDeletingKey(key);
    setError("");
    setNotice("");
    try {
      await deleteAssessmentById(id);
      setAssessments((prev) => prev.filter((item) => item.id !== id));
      setConfirmDeleteKey(null);
      if (expandedKey === key) setExpandedKey(null);
      setNotice(`Deleted assessment record #${id}.`);
    } catch (err) {
      setError(err.message || `Failed to delete assessment record #${id}.`);
    } finally {
      setDeletingKey(null);
    }
  }

  async function handleDeleteScreening(id) {
    const key = `screening-${id}`;
    setDeletingKey(key);
    setError("");
    setNotice("");
    try {
      await deleteScreeningById(id);
      setScreenings((prev) => prev.filter((item) => item.id !== id));
      setConfirmDeleteKey(null);
      if (expandedKey === key) setExpandedKey(null);
      setNotice(`Deleted screening record #${id}.`);
    } catch (err) {
      setError(err.message || `Failed to delete screening record #${id}.`);
    } finally {
      setDeletingKey(null);
    }
  }

  const filteredScreenings =
    screeningFilter === "all"
      ? screenings
      : screenings.filter((r) => r.screening_type === screeningFilter);

  return (
    <div className="history-page">
      <div className="history-toolbar">
        <div className="section-header" style={{ marginBottom: 0 }}>
          <span className="eyebrow">Consent-Saved Records</span>
          <h1>Assessment History</h1>
          <p>
            Only records you explicitly consented to save appear here. You can view
            details or permanently delete any record anytime.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={loadAllRecords}
          disabled={loading}
        >
          <RefreshCw
            size={15}
            className={loading ? "spinner" : ""}
            aria-hidden="true"
          />
          Refresh
        </button>
      </div>

      <div className="tab-bar" role="tablist" aria-label="History record categories">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "screenings"}
          className={`tab-btn${activeTab === "screenings" ? " active" : ""}`}
          onClick={() => setActiveTab("screenings")}
        >
          PHQ-9 &amp; GAD-7 Screenings ({screenings.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "assessments"}
          className={`tab-btn${activeTab === "assessments" ? " active" : ""}`}
          onClick={() => setActiveTab("assessments")}
        >
          Workplace Survey Records ({assessments.length})
        </button>
      </div>

      {notice && (
        <div style={{ marginBottom: "1rem" }}>
          <StatusAlert variant="success" message={notice} />
        </div>
      )}

      {error && (
        <div style={{ marginBottom: "1rem" }}>
          <StatusAlert
            variant="error"
            title="Could not complete request"
            message={error}
          >
            <div style={{ marginTop: "0.45rem" }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={loadAllRecords}
              >
                Try Again
              </button>
            </div>
          </StatusAlert>
        </div>
      )}

      {loading ? (
        <div className="history-list">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : activeTab === "screenings" ? (
        <>
          <div className="filter-pills" role="group" aria-label="Filter screening type">
            {[
              { id: "all", label: "All Screenings" },
              { id: "phq9", label: "PHQ-9" },
              { id: "gad7", label: "GAD-7" },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                className={`filter-pill${screeningFilter === item.id ? " active" : ""}`}
                onClick={() => setScreeningFilter(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {filteredScreenings.length === 0 ? (
            <div className="card empty-state">
              <span className="icon-chip" aria-hidden="true" style={{ width: 52, height: 52 }}>
                <History size={25} />
              </span>
              <h2 style={{ fontSize: "1.35rem" }}>No saved screening records yet</h2>
              <p>
                PHQ-9 and GAD-7 screenings are never saved automatically. Complete a
                screening and check the explicit consent box to save a record here.
              </p>
              <div className="hero-actions" style={{ justifyContent: "center" }}>
                <Link to="/phq-9" className="btn btn-primary btn-sm">
                  Start PHQ-9
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
                <Link to="/gad-7" className="btn btn-secondary btn-sm">
                  Start GAD-7
                </Link>
              </div>
            </div>
          ) : (
            <div className="history-list">
              {filteredScreenings.map((record) => {
                const key = `screening-${record.id}`;
                const isExpanded = expandedKey === key;
                const isConfirming = confirmDeleteKey === key;
                const isDeleting = deletingKey === key;
                const def = SCREENING_DEFINITIONS[record.screening_type];
                const pct =
                  record.max_score > 0
                    ? Math.round((record.total_score / record.max_score) * 100)
                    : 0;

                return (
                  <article key={key} className="card">
                    <div className="history-card-header">
                      <div>
                        <div className="history-card-title">
                          <strong style={{ fontFamily: "var(--font-heading)", fontSize: "1.06rem" }}>
                            {record.name} · Record #{record.id}
                          </strong>
                          <span className="badge badge-sage">
                            {record.total_score} / {record.max_score}
                          </span>
                          <span
                            className={`badge ${
                              record.safety_flagged ? "badge-danger" : "badge-slate"
                            }`}
                          >
                            {record.severity}
                          </span>
                          {record.safety_flagged && (
                            <span className="badge badge-danger">
                              <ShieldAlert size={13} aria-hidden="true" />
                              Safety Support Noted
                            </span>
                          )}
                        </div>
                        <div className="history-meta">
                          <Calendar size={14} aria-hidden="true" />
                          <span>{formatTimestamp(record.created_at)}</span>
                        </div>
                      </div>

                      <div className="history-card-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            setExpandedKey((prev) => (prev === key ? null : key))
                          }
                          aria-expanded={isExpanded}
                        >
                          {isExpanded ? (
                            <>
                              Hide Details
                              <ChevronUp size={15} aria-hidden="true" />
                            </>
                          ) : (
                            <>
                              View Answers
                              <ChevronDown size={15} aria-hidden="true" />
                            </>
                          )}
                        </button>

                        {isConfirming ? (
                          <div className="confirm-inline">
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => handleDeleteScreening(record.id)}
                              disabled={isDeleting}
                            >
                              {isDeleting ? (
                                <Loader2 size={14} className="spinner" aria-hidden="true" />
                              ) : (
                                "Confirm Delete"
                              )}
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => setConfirmDeleteKey(null)}
                              disabled={isDeleting}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-danger-outline btn-sm"
                            onClick={() => setConfirmDeleteKey(key)}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                            Delete
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mini-bar-track" style={{ marginTop: "0.9rem" }}>
                      <div
                        className="mini-bar-fill"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: record.safety_flagged
                            ? "#a23b3b"
                            : "#1f5f5b",
                        }}
                      />
                    </div>

                    {isExpanded && (
                      <div style={{ marginTop: "1rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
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
          )}
        </>
      ) : assessments.length === 0 ? (
        <div className="card empty-state">
          <span className="icon-chip" aria-hidden="true" style={{ width: 52, height: 52 }}>
            <History size={25} />
          </span>
          <h2 style={{ fontSize: "1.35rem" }}>No saved workplace survey records yet</h2>
          <p>
            Workplace surveys are never persisted automatically. Complete the survey
            and check the explicit consent box on the results page to save a record.
          </p>
          <Link to="/assessment" className="btn btn-primary">
            Start Survey
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <>
          <div className="stats-strip">
            <div className="card stat-card">
              <span className="stat-label">Total Saved</span>
              <span className="stat-value">{assessments.length}</span>
            </div>
            <div className="card stat-card">
              <span className="stat-label">Most Recent</span>
              <span className="stat-value" style={{ fontSize: "1.05rem", marginTop: "0.25rem" }}>
                {formatTimestamp(assessments[0]?.created_at)}
              </span>
            </div>
            <div className="card stat-card">
              <span className="stat-label">Latest Model Version</span>
              <span className="stat-value" style={{ fontSize: "1.05rem", marginTop: "0.25rem" }}>
                {assessments[0]?.model_version || "—"}
              </span>
            </div>
          </div>

          <div className="history-list">
            {assessments.map((record) => {
              const key = `assessment-${record.id}`;
              const isExpanded = expandedKey === key;
              const isConfirming = confirmDeleteKey === key;
              const isDeleting = deletingKey === key;
              const probs = record.estimated_probabilities || {};
              const probEntries = Object.entries(probs);
              const isYes = record.predicted_category === "Yes";

              return (
                <article key={key} className="card">
                  <div className="history-card-header">
                    <div>
                      <div className="history-card-title">
                        <strong style={{ fontFamily: "var(--font-heading)", fontSize: "1.06rem" }}>
                          Record #{record.id}
                        </strong>
                        <span className={`badge ${isYes ? "badge-warm" : "badge-sage"}`}>
                          Estimate: {record.predicted_category}
                        </span>
                        <span className="badge badge-slate">{record.model_version}</span>
                      </div>
                      <div className="history-meta">
                        <Calendar size={14} aria-hidden="true" />
                        <span>{formatTimestamp(record.created_at)}</span>
                      </div>
                    </div>

                    <div className="history-card-actions">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          setExpandedKey((prev) => (prev === key ? null : key))
                        }
                        aria-expanded={isExpanded}
                      >
                        {isExpanded ? (
                          <>
                            Hide Details
                            <ChevronUp size={15} aria-hidden="true" />
                          </>
                        ) : (
                          <>
                            View Answers
                            <ChevronDown size={15} aria-hidden="true" />
                          </>
                        )}
                      </button>

                      {isConfirming ? (
                        <div className="confirm-inline">
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleDeleteAssessment(record.id)}
                            disabled={isDeleting}
                          >
                            {isDeleting ? (
                              <Loader2 size={14} className="spinner" aria-hidden="true" />
                            ) : (
                              "Confirm Delete"
                            )}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setConfirmDeleteKey(null)}
                            disabled={isDeleting}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-danger-outline btn-sm"
                          onClick={() => setConfirmDeleteKey(key)}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>

                  {probEntries.length > 0 && (
                    <div className="mini-bars">
                      {probEntries.map(([label, value]) => {
                        const pct = Math.max(0, Math.min(100, Number(value) * 100));
                        return (
                          <div key={label} className="mini-bar-row">
                            <div className="mini-bar-label">
                              <span>{label}</span>
                              <span>{pct.toFixed(1)}%</span>
                            </div>
                            <div className="mini-bar-track">
                              <div
                                className="mini-bar-fill"
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor:
                                    label === "Yes" ? "#b86f35" : "#1f5f5b",
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {isExpanded && (
                    <div className="answers-grid">
                      {Object.entries(record.assessment_data || {}).map(([fieldKey, val]) => (
                        <div key={fieldKey} className="answer-item">
                          <span className="answer-q">{FIELD_LABEL_MAP[fieldKey] || fieldKey}</span>
                          <span className="answer-a">
                            {val === null || val === undefined || val === ""
                              ? "Not provided (imputed)"
                              : String(val)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}

      <div style={{ marginTop: "2rem" }}>
        <DisclaimerBanner />
      </div>
    </div>
  );
}
