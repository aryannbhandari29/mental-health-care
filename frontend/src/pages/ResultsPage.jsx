import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  History,
  Info,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { FIELD_LABEL_MAP } from "../config/assessmentSchema";
import { saveAssessment } from "../services/api";
import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import ProbabilityCharts from "../components/ProbabilityCharts";
import StatusAlert from "../components/StatusAlert";

export default function ResultsPage({ latestResult, onRecordSaved }) {
  const [consentChecked, setConsentChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [showAnswers, setShowAnswers] = useState(false);

  if (!latestResult || !latestResult.prediction) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="No survey result yet"
        description="Complete the optional workplace wellness survey to view pattern comparisons and charts here."
        actions={
          <>
            <Link to="/assessment" className="btn btn-primary">
              Take Survey <ArrowRight size={16} />
            </Link>
            <Link to="/history" className="btn btn-secondary">
              View History
            </Link>
          </>
        }
      />
    );
  }

  const { prediction, assessmentData, savedRecord } = latestResult;
  const isYes = prediction.predicted_category === "Yes";

  async function handleSave() {
    if (!consentChecked || saving || savedRecord) return;
    setSaveError("");
    setSaving(true);
    try {
      const created = await saveAssessment({
        consent: true,
        assessmentData,
        predictedCategory: prediction.predicted_category,
        estimatedProbabilities: prediction.estimated_probabilities,
        modelVersion: prediction.model_version,
      });
      onRecordSaved(created);
    } catch (err) {
      setSaveError(err.message || "Could not save this survey result.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        badge={<span className="badge badge-lavender">Survey Pattern Summary</span>}
        title="Workplace Survey Results"
        description="Historical workplace survey pattern comparison — separate from PHQ-9 and GAD-7 assessments."
        actions={
          <Link to="/model-info" className="btn btn-ghost btn-sm">
            <Info size={15} aria-hidden="true" />
            Model Info
          </Link>
        }
      />

      <section className="card card-elevated card-lavender">
        <div className="score-hero">
          <div style={{ maxWidth: "60ch" }}>
            <span className="badge badge-neutral" style={{ marginBottom: "0.65rem" }}>
              {savedRecord ? "Saved to History" : "Not Saved"}
            </span>
            <h2 style={{ fontSize: "clamp(1.35rem, 2.5vw, 1.7rem)", marginBottom: "0.45rem" }}>
              {isYes
                ? "Pattern aligns with seeking workplace support"
                : "Pattern aligns with not reporting prior treatment"}
            </h2>
            <p style={{ fontSize: "0.92rem", color: "var(--text-secondary)" }}>
              Based on historical survey responses with similar characteristics. This is
              an informational comparison and not a diagnosis of any condition.
            </p>
          </div>
        </div>
      </section>

      <ProbabilityCharts estimatedProbabilities={prediction.estimated_probabilities} />

      <section className="card">
        {savedRecord ? (
          <StatusAlert
            variant="success"
            title="Saved to History & Progress"
            message="You can review or delete this survey record anytime."
          >
            <div style={{ marginTop: "0.45rem" }}>
              <Link to="/history" className="btn btn-primary btn-sm">
                <History size={15} aria-hidden="true" />
                Open History
              </Link>
            </div>
          </StatusAlert>
        ) : (
          <div className="consent-box" style={{ background: "transparent", border: "none", padding: 0 }}>
            <h2 style={{ fontSize: "1.1rem" }}>Save this survey result?</h2>
            <label className="consent-checkbox">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
              />
              <span>
                I understand this comparison is informational only and consent to saving
                these responses to my history.
              </span>
            </label>
            {saveError && <StatusAlert variant="error" message={saveError} />}
            <div style={{ display: "flex", gap: "0.65rem", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!consentChecked || saving}
                onClick={handleSave}
              >
                {saving ? <><Loader2 size={16} className="spinner" /> Saving...</> : <><ShieldCheck size={16} /> Save Result</>}
              </button>
              <Link to="/assessment" className="btn btn-secondary">
                Take Again
              </Link>
            </div>
          </div>
        )}
      </section>

      <section className="card">
        <button
          type="button"
          className="btn btn-ghost"
          style={{ width: "100%", justifyContent: "space-between", padding: "0.2rem 0" }}
          onClick={() => setShowAnswers((prev) => !prev)}
        >
          <span style={{ fontWeight: 600, fontSize: "0.98rem", color: "var(--text)" }}>
            Review Your Responses
          </span>
          {showAnswers ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>
        {showAnswers && (
          <div className="answers-grid">
            {Object.entries(assessmentData || {}).map(([key, val]) => (
              <div key={key} className="answer-item">
                <span className="answer-q">{FIELD_LABEL_MAP[key] || key}</span>
                <span className="answer-a">
                  {val === null || val === undefined || val === "" ? "Not provided" : String(val)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
