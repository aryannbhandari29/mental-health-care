import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Database,
  History,
  Loader2,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { FIELD_LABEL_MAP } from "../config/assessmentSchema";
import { saveAssessment } from "../services/api";
import DisclaimerBanner from "../components/DisclaimerBanner";
import ProbabilityCharts from "../components/ProbabilityCharts";
import StatusAlert from "../components/StatusAlert";

export default function ResultsPage({ latestResult, onRecordSaved }) {
  const [consentChecked, setConsentChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [showAnswers, setShowAnswers] = useState(false);

  if (!latestResult || !latestResult.prediction) {
    return (
      <div className="card card-elevated empty-state">
        <span className="icon-chip" aria-hidden="true" style={{ width: 52, height: 52 }}>
          <ClipboardList size={26} />
        </span>
        <h1 style={{ fontSize: "1.6rem" }}>No assessment result yet</h1>
        <p>
          Complete the mental health check-in to generate an informational estimate
          from the live Random Forest API. Results are kept only in memory unless you
          consent to save them.
        </p>
        <div className="hero-actions" style={{ justifyContent: "center" }}>
          <Link to="/assessment" className="btn btn-primary">
            Start Assessment
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
          <Link to="/history" className="btn btn-secondary">
            <History size={17} aria-hidden="true" />
            View Saved History
          </Link>
        </div>
      </div>
    );
  }

  const { prediction, assessmentData, savedRecord } = latestResult;
  const isYes = prediction.predicted_category === "Yes";

  const summaryTitle = isYes
    ? "Yes — Survey pattern aligns with seeking treatment"
    : "No — Survey pattern aligns with not reporting treatment";

  const summaryDescription = isYes
    ? "Among respondents with similar workplace and background patterns in the OSMI 2014 dataset, the Random Forest model estimates a higher likelihood of having sought mental health treatment."
    : "Among respondents with similar workplace and background patterns in the OSMI 2014 dataset, the Random Forest model estimates a lower likelihood of having sought mental health treatment.";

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
      setSaveError(
        err.message || "Could not save your assessment. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="results-stack">
      <div className="section-header" style={{ marginBottom: 0 }}>
        <span className="eyebrow">Assessment Results</span>
        <h1>Your Informational Estimate</h1>
        <p>
          Review the predicted category and estimated class probabilities returned by
          the trained Random Forest model.
        </p>
      </div>

      <section className="card card-elevated result-hero-card">
        <div className="result-category-block">
          <div className="result-meta">
            <span className="badge badge-sage">
              Model: {prediction.model_version}
            </span>
            <span className="badge badge-slate">
              Target: {prediction.target || "treatment"}
            </span>
            {savedRecord ? (
              <span className="badge badge-sage">
                <ShieldCheck size={14} aria-hidden="true" />
                Saved (Record #{savedRecord.id})
              </span>
            ) : (
              <span className="badge badge-warm">
                <Lock size={14} aria-hidden="true" />
                Not Saved Automatically
              </span>
            )}
          </div>
          <div className={`result-category-value${isYes ? " warm" : ""}`}>
            {summaryTitle}
          </div>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.97rem" }}>
            {summaryDescription}
          </p>
        </div>
      </section>

      <ProbabilityCharts
        estimatedProbabilities={prediction.estimated_probabilities}
      />

      <DisclaimerBanner>{prediction.disclaimer}</DisclaimerBanner>

      <section className="card consent-card" aria-labelledby="consent-heading">
        <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
          <span className="icon-chip" aria-hidden="true">
            <Database size={19} />
          </span>
          <div>
            <h2 id="consent-heading" style={{ fontSize: "1.2rem" }}>
              Save this assessment to your local history?
            </h2>
            <p style={{ fontSize: "0.89rem", color: "var(--text-secondary)" }}>
              Nothing has been written to SQLite yet. You can keep this session
              private or explicitly opt in to save it.
            </p>
          </div>
        </div>

        {savedRecord ? (
          <StatusAlert
            variant="success"
            title="Assessment saved with your consent"
            message={`Saved as record #${savedRecord.id}. You can view or delete it anytime from Assessment History.`}
          >
            <div style={{ marginTop: "0.5rem" }}>
              <Link to="/history" className="btn btn-primary btn-sm">
                <History size={15} aria-hidden="true" />
                Open Assessment History
              </Link>
            </div>
          </StatusAlert>
        ) : (
          <>
            <label className="consent-checkbox">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
              />
              <span>
                I understand this result is strictly informational (not a clinical
                diagnosis) and I give explicit consent to save my assessment answers,
                predicted category, estimated probabilities, and model version to the
                local SQLite database.
              </span>
            </label>

            {saveError && (
              <StatusAlert
                variant="error"
                title="Unable to save assessment"
                message={saveError}
              />
            )}

            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!consentChecked || saving}
                onClick={handleSave}
              >
                {saving ? (
                  <>
                    <Loader2 size={17} className="spinner" aria-hidden="true" />
                    Saving...
                  </>
                ) : (
                  <>
                    <ShieldCheck size={17} aria-hidden="true" />
                    Save Assessment
                  </>
                )}
              </button>
              <Link to="/assessment" className="btn btn-secondary">
                Take Another Assessment
              </Link>
            </div>
          </>
        )}
      </section>

      <section className="card">
        <button
          type="button"
          className="btn btn-ghost"
          style={{ width: "100%", justifyContent: "space-between", padding: "0.25rem 0" }}
          onClick={() => setShowAnswers((prev) => !prev)}
          aria-expanded={showAnswers}
        >
          <span style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: "1.05rem", color: "var(--text)" }}>
            Review Submitted Survey Answers ({Object.keys(assessmentData || {}).length} fields)
          </span>
          {showAnswers ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>

        {showAnswers && (
          <div className="answers-grid">
            {Object.entries(assessmentData || {}).map(([key, val]) => (
              <div key={key} className="answer-item">
                <span className="answer-q">{FIELD_LABEL_MAP[key] || key}</span>
                <span className="answer-a">
                  {val === null || val === undefined || val === ""
                    ? "Not provided (imputed)"
                    : String(val)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
