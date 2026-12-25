import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Database,
  History,
  Loader2,
  Lock,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import {
  SCREENING_RESPONSE_OPTIONS,
} from "../config/screeningDefinitions";
import { saveScreening, scoreScreening } from "../services/api";
import DisclaimerBanner from "./DisclaimerBanner";
import SafetySupportCard from "./SafetySupportCard";
import StatusAlert from "./StatusAlert";

function getScoreTone(totalScore, maxScore, safetyFlagged) {
  if (safetyFlagged) return "danger";
  const ratio = maxScore > 0 ? totalScore / maxScore : 0;
  if (ratio >= 0.65) return "danger";
  if (ratio >= 0.35) return "warm";
  return "sage";
}

export default function ScreeningFlow({
  definition,
  onScreeningComplete,
  onScreeningSaved,
}) {
  const questionCount = definition.questions.length;
  const [answers, setAnswers] = useState(() => Array(questionCount).fill(null));
  const [missingIndices, setMissingIndices] = useState(() => new Set());
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState("");
  const [result, setResult] = useState(null);

  const [consentChecked, setConsentChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [savedRecord, setSavedRecord] = useState(null);

  const answeredCount = answers.filter((v) => v !== null).length;
  const progressPercent = (answeredCount / questionCount) * 100;
  const q9SelectedValue =
    definition.hasSafetyItem && definition.safetyQuestionIndex >= 0
      ? answers[definition.safetyQuestionIndex]
      : null;
  const showInlineQ9Safety =
    definition.hasSafetyItem && q9SelectedValue !== null && q9SelectedValue > 0;

  function handleSelect(index, value) {
    setAnswers((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
    setMissingIndices((prev) => {
      if (!prev.has(index)) return prev;
      const next = new Set(prev);
      next.delete(index);
      return next;
    });
    if (apiError) setApiError("");
  }

  function handleReset() {
    setAnswers(Array(questionCount).fill(null));
    setMissingIndices(new Set());
    setApiError("");
    setResult(null);
    setConsentChecked(false);
    setSaveError("");
    setSavedRecord(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setApiError("");

    const missing = new Set();
    answers.forEach((value, idx) => {
      if (value === null) missing.add(idx);
    });

    if (missing.size > 0) {
      setMissingIndices(missing);
      setApiError(
        `Please answer all ${questionCount} questions (${missing.size} remaining) to calculate your screening score.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const scored = await scoreScreening(definition.type, answers);
      setResult(scored);
      setSavedRecord(null);
      setConsentChecked(false);
      setSaveError("");
      if (onScreeningComplete) {
        onScreeningComplete({
          type: definition.type,
          result: scored,
          savedRecord: null,
        });
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setApiError(
        err.message || "Unable to score your screening right now. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSave() {
    if (!result || !consentChecked || saving || savedRecord) return;
    setSaveError("");
    setSaving(true);
    try {
      const created = await saveScreening({
        consent: true,
        screeningType: definition.type,
        answers: result.answers,
      });
      setSavedRecord(created);
      if (onScreeningSaved) {
        onScreeningSaved({
          type: definition.type,
          record: created,
        });
      }
    } catch (err) {
      setSaveError(
        err.message || "Could not save your screening record. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  if (result) {
    const tone = getScoreTone(
      result.total_score,
      result.max_score,
      result.safety_flagged
    );
    const gaugePercent =
      result.max_score > 0
        ? Math.min(100, Math.round((result.total_score / result.max_score) * 100))
        : 0;

    return (
      <div className="assessment-shell">
        <div className="section-header" style={{ marginBottom: "0.25rem" }}>
          <span className="eyebrow">
            <ClipboardCheck size={14} aria-hidden="true" />
            {definition.name} Screening Result
          </span>
          <h1>{definition.fullName} Summary</h1>
          <p>
            Calculated server-side from your responses covering the past two weeks.
          </p>
        </div>

        {result.safety_flagged && (
          <SafetySupportCard
            urgent
            message={result.safety_message}
            resources={result.safety_resources}
          />
        )}

        <section className="card card-elevated screening-result-card">
          <div className="result-meta">
            <span className="badge badge-sage">{result.name}</span>
            <span
              className={`badge ${
                tone === "danger"
                  ? "badge-danger"
                  : tone === "warm"
                  ? "badge-warm"
                  : "badge-sage"
              }`}
            >
              {result.severity}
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

          <div className="score-display-row">
            <div>
              <div className={`score-number tone-${tone}`}>
                {result.total_score}
                <span className="score-max"> / {result.max_score}</span>
              </div>
              <p className="score-caption">{result.severity}</p>
            </div>
          </div>

          <div className="score-gauge-track" aria-label={`Score ${result.total_score} out of ${result.max_score}`}>
            <div
              className={`score-gauge-fill tone-${tone}`}
              style={{ width: `${gaugePercent}%` }}
            />
          </div>

          <div className="screening-explanation">
            <div>
              <h3>What this range means</h3>
              <p>{result.explanation}</p>
            </div>
            <div>
              <h3>Supportive next steps</h3>
              <p>{result.guidance}</p>
            </div>
          </div>
        </section>

        <section className="card">
          <h2 style={{ fontSize: "1.1rem", marginBottom: "0.75rem" }}>
            Standard {definition.name} Severity Scale
          </h2>
          <div className="severity-scale-grid">
            {definition.severityBands.map((band) => {
              const isCurrent =
                result.total_score >= band.min && result.total_score <= band.max;
              return (
                <div
                  key={band.label}
                  className={`severity-band-tile${isCurrent ? " current" : ""}`}
                >
                  <span className="severity-range">
                    {band.min}–{band.max}
                  </span>
                  <span className="severity-label">{band.label}</span>
                  {isCurrent && (
                    <CheckCircle2 size={15} className="severity-check" aria-label="Your score range" />
                  )}
                </div>
              );
            })}
          </div>
          <p className="field-helper" style={{ marginTop: "0.75rem" }}>
            Source: {definition.citation}
          </p>
        </section>

        {!result.safety_flagged && (
          <SafetySupportCard resources={result.safety_resources} />
        )}

        <DisclaimerBanner title="Screening Tool — Not a Clinical Diagnosis">
          {result.disclaimer}
        </DisclaimerBanner>

        <section className="card consent-card" aria-labelledby="screening-consent-heading">
          <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
            <span className="icon-chip" aria-hidden="true">
              <Database size={19} />
            </span>
            <div>
              <h2 id="screening-consent-heading" style={{ fontSize: "1.18rem" }}>
                Save this {definition.name} screening?
              </h2>
              <p style={{ fontSize: "0.89rem", color: "var(--text-secondary)" }}>
                Nothing has been stored in SQLite yet. Save only if you explicitly
                consent.
              </p>
            </div>
          </div>

          {savedRecord ? (
            <StatusAlert
              variant="success"
              title="Screening saved with your consent"
              message={`Saved as ${definition.name} record #${savedRecord.id}. You can review or delete it anytime from History.`}
            >
              <div style={{ marginTop: "0.5rem" }}>
                <Link to="/history" className="btn btn-primary btn-sm">
                  <History size={15} aria-hidden="true" />
                  Open History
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
                  I understand this is a screening tool (not a diagnosis) and I give
                  explicit consent to save my {definition.name} answers, score, and
                  severity category to the local SQLite database.
                </span>
              </label>

              {saveError && (
                <StatusAlert
                  variant="error"
                  title="Unable to save screening"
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
                      Save Screening
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleReset}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  Retake {definition.name}
                </button>
                <Link to="/" className="btn btn-ghost">
                  Return to Dashboard
                </Link>
              </div>
            </>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="assessment-shell">
      <div className="section-header" style={{ marginBottom: "0.25rem" }}>
        <span className="eyebrow">
          <ClipboardCheck size={14} aria-hidden="true" />
          Validated Screening · Not Saved Automatically
        </span>
        <h1>
          {definition.name}: {definition.fullName}
        </h1>
        <p>{definition.subtitle}</p>
      </div>

      <DisclaimerBanner title="Screening Tool — Not a Clinical Diagnosis">
        {definition.name} is a validated self-reflection screening tool, not a
        diagnosis. Your answers are scored on the server and are{" "}
        <strong>never</strong> saved without your explicit consent.
      </DisclaimerBanner>

      <div className="card" style={{ padding: "1rem 1.25rem" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: "0.88rem",
            fontWeight: 600,
            color: "var(--text-secondary)",
            marginBottom: "0.5rem",
          }}
        >
          <span>Progress</span>
          <span>
            {answeredCount} of {questionCount} answered
          </span>
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-valuenow={answeredCount}
          aria-valuemin={0}
          aria-valuemax={questionCount}
        >
          <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
        </div>
      </div>

      {apiError && (
        <StatusAlert variant="error" title="Please review your responses" message={apiError} />
      )}

      <form className="card card-elevated" onSubmit={handleSubmit} noValidate>
        <div className="screening-timeframe">
          <strong>{definition.timeframe}</strong>
          <span>
            Choose the option that best reflects your experience during the past 2
            weeks (0 = Not at all, 3 = Nearly every day).
          </span>
        </div>

        <div className="form-fields">
          {definition.questions.map((question, idx) => {
            const selectedValue = answers[idx];
            const isMissing = missingIndices.has(idx);
            const labelId = `${definition.type}-q-${idx + 1}`;
            const isSafetyItem =
              definition.hasSafetyItem && idx === definition.safetyQuestionIndex;

            return (
              <div
                key={labelId}
                className={`field-group${isMissing ? " field-group-missing" : ""}`}
              >
                <span className="field-label" id={labelId}>
                  <span className="question-index">{idx + 1}.</span> {question}
                </span>

                <div
                  className="screening-options-grid"
                  role="radiogroup"
                  aria-labelledby={labelId}
                >
                  {SCREENING_RESPONSE_OPTIONS.map((opt) => {
                    const selected = selectedValue === opt.value;
                    return (
                      <label
                        key={opt.value}
                        className={`screening-option-card${selected ? " selected" : ""}`}
                      >
                        <input
                          type="radio"
                          name={labelId}
                          value={opt.value}
                          checked={selected}
                          onChange={() => handleSelect(idx, opt.value)}
                        />
                        <span className="screening-option-score">{opt.value}</span>
                        <span className="screening-option-label">{opt.label}</span>
                      </label>
                    );
                  })}
                </div>

                {isMissing && (
                  <span className="field-error" role="alert">
                    Please select a response for question {idx + 1}.
                  </span>
                )}

                {isSafetyItem && showInlineQ9Safety && (
                  <div style={{ marginTop: "0.75rem" }}>
                    <SafetySupportCard urgent />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="form-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={handleReset}
            disabled={submitting}
          >
            <RotateCcw size={15} aria-hidden="true" />
            Clear Answers
          </button>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 size={17} className="spinner" aria-hidden="true" />
                Calculating Score...
              </>
            ) : (
              <>
                View {definition.name} Score
                <ArrowRight size={17} aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </form>

      <p className="field-helper" style={{ textAlign: "center" }}>
        {definition.citation}
      </p>
    </div>
  );
}
