import { useState } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  History,
  Loader2,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { SCREENING_RESPONSE_OPTIONS } from "../config/screeningDefinitions";
import { saveScreening, scoreScreening } from "../services/api";
import PageHeader from "./PageHeader";
import SafetySupportCard from "./SafetySupportCard";
import StatusAlert from "./StatusAlert";

function getResultClass(totalScore, maxScore, safetyFlagged) {
  if (safetyFlagged) return "high";
  const ratio = maxScore > 0 ? totalScore / maxScore : 0;
  if (ratio >= 0.65) return "high";
  if (ratio >= 0.35) return "moderate";
  return "low";
}

export default function ScreeningFlow({
  definition,
  onScreeningComplete,
  onScreeningSaved,
}) {
  const questionCount = definition.questions.length;
  const [answers, setAnswers] = useState(() => Array(questionCount).fill(null));
  const [missingSet, setMissingSet] = useState(() => new Set());
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState("");
  const [result, setResult] = useState(null);

  const [consentChecked, setConsentChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [savedRecord, setSavedRecord] = useState(null);

  const answeredCount = answers.filter((v) => v !== null).length;
  const progressPercent = Math.round((answeredCount / questionCount) * 100);

  function handleSelect(qIndex, value) {
    setAnswers((prev) => {
      const next = [...prev];
      next[qIndex] = value;
      return next;
    });
    if (missingSet.has(qIndex)) {
      setMissingSet((prev) => {
        const next = new Set(prev);
        next.delete(qIndex);
        return next;
      });
    }
    if (apiError) setApiError("");
  }

  function handleReset() {
    setAnswers(Array(questionCount).fill(null));
    setMissingSet(new Set());
    setApiError("");
    setResult(null);
    setConsentChecked(false);
    setSaveError("");
    setSavedRecord(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const missing = new Set();
    answers.forEach((v, i) => {
      if (v === null) missing.add(i);
    });
    if (missing.size > 0) {
      setMissingSet(missing);
      setApiError("Please answer all questions before calculating your results.");
      return;
    }

    setApiError("");
    setSubmitting(true);
    try {
      const scored = await scoreScreening(definition.type, answers);
      setResult(scored);
      setSavedRecord(null);
      setConsentChecked(false);
      setSaveError("");
      onScreeningComplete?.({
        type: definition.type,
        result: scored,
        savedRecord: null,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setApiError(err.message || "Could not calculate your score right now. Please try again.");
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
      onScreeningSaved?.({ type: definition.type, record: created });
    } catch (err) {
      setSaveError(err.message || "Could not save this assessment right now.");
    } finally {
      setSaving(false);
    }
  }

  if (result) {
    const resultClass = getResultClass(
      result.total_score,
      result.max_score,
      result.safety_flagged
    );
    const bandChartData = definition.severityBands.map((band) => {
      const isCurrent =
        result.total_score >= band.min && result.total_score <= band.max;
      return {
        name: band.label.replace(" depression", "").replace(" anxiety", ""),
        range: `${band.min}–${band.max}`,
        active: isCurrent,
        cap: band.max,
      };
    });

    return (
      <section className="card page-stack">
        <PageHeader
          title={`${definition.name}: ${definition.fullName} Results`}
          description="Your self-reflection summary based on the past two weeks."
          actions={
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleReset}>
              <RotateCcw size={14} aria-hidden="true" />
              Retake
            </button>
          }
        />

        {result.safety_flagged && (
          <SafetySupportCard
            urgent
            message={result.safety_message}
            resources={result.safety_resources}
          />
        )}

        <div className={`results ${resultClass}`}>
          <div className="score-display">
            {result.total_score}/{result.max_score}
          </div>
          <h2>{result.severity}</h2>
          <p style={{ maxWidth: "56ch" }}>{result.guidance}</p>
          <p style={{ fontSize: "0.86rem", opacity: 0.9, maxWidth: "58ch" }}>
            This is a screening tool for self-reflection, not a medical diagnosis.
          </p>
        </div>

        <div className="card-inner">
          <h3 style={{ fontSize: "1rem", marginBottom: "0.35rem" }}>What this range means</h3>
          <p style={{ fontSize: "0.93rem", color: "var(--text-secondary)", marginBottom: "1rem" }}>
            {result.explanation}
          </p>

          <div className="chart-box-sm">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bandChartData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e7f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#52586c" }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, result.max_score]} tick={{ fontSize: 12, fill: "#787e92" }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(_, __, item) =>
                    item?.payload?.active
                      ? [`Your score: ${result.total_score}`, `Range ${item.payload.range}`]
                      : [`Range ${item.payload.range}`, "Reference"]
                  }
                  contentStyle={{ borderRadius: "12px", border: "1px solid #e4e7f0" }}
                />
                <Bar dataKey="cap" radius={[10, 10, 0, 0]} maxBarSize={58}>
                  {bandChartData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={entry.active ? "#6C63FF" : "#dfe3ef"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="severity-scale" style={{ marginTop: "1rem" }}>
            {definition.severityBands.map((band) => {
              const current =
                result.total_score >= band.min && result.total_score <= band.max;
              return (
                <div
                  key={band.label}
                  className={`severity-tile${current ? " current" : ""}`}
                >
                  <strong>{band.min}–{band.max}</strong>
                  <span>{band.label}</span>
                  {current && (
                    <CheckCircle2
                      size={15}
                      color="var(--primary)"
                      style={{ position: "absolute", top: 10, right: 10 }}
                      aria-label="Your current range"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {!result.safety_flagged && (
          <SafetySupportCard resources={result.safety_resources} />
        )}

        {savedRecord ? (
          <StatusAlert
            variant="success"
            title="Saved to History"
            message={`Your ${definition.name} result is saved and can be reviewed or deleted anytime.`}
          >
            <div style={{ marginTop: "0.45rem" }}>
              <Link to="/history" className="btn btn-primary btn-sm">
                <History size={15} aria-hidden="true" />
                View History
              </Link>
            </div>
          </StatusAlert>
        ) : (
          <div className="consent-box">
            <label className="consent-checkbox">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
              />
              <span>
                I understand this is a screening reflection (not a diagnosis) and
                consent to saving my {definition.name} responses and score.
              </span>
            </label>
            {saveError && <StatusAlert variant="error" message={saveError} />}
            <div>
              <button
                type="button"
                className="btn btn-success"
                disabled={!consentChecked || saving}
                onClick={handleSave}
              >
                {saving ? (
                  <>
                    <Loader2 size={16} className="spinner" aria-hidden="true" />
                    Saving...
                  </>
                ) : (
                  <>
                    <ShieldCheck size={16} aria-hidden="true" />
                    Save Result
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        <p className="field-helper" style={{ textAlign: "center" }}>
          Reference: {definition.citation}
        </p>
      </section>
    );
  }

  return (
    <form className="card page-stack" onSubmit={handleSubmit} noValidate>
      <PageHeader
        title={`${definition.name}: ${definition.fullName}`}
        description={definition.timeframe}
      />

      <div className="progress-container">
        <div className="section-heading" style={{ marginBottom: 0 }}>
          <span className="field-helper">
            {answeredCount} of {questionCount} questions answered
          </span>
          <span className="badge badge-primary">{progressPercent}%</span>
        </div>
        <div className="progress-track" role="progressbar" aria-valuenow={answeredCount} aria-valuemin={0} aria-valuemax={questionCount}>
          <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
        </div>
      </div>

      {apiError && <StatusAlert variant="error" message={apiError} />}

      <div className="form-stack">
        {definition.questions.map((question, qIndex) => {
          const isMissing = missingSet.has(qIndex);
          const isSafetyItem =
            definition.hasSafetyItem && qIndex === definition.safetyQuestionIndex;
          const showInlineSafety =
            isSafetyItem && answers[qIndex] !== null && answers[qIndex] > 0;

          return (
            <div
              key={qIndex}
              className={`question${isMissing ? " unanswered" : ""}`}
            >
              <h3 id={`${definition.type}-q-${qIndex}`}>
                {qIndex + 1}. {question}
              </h3>
              <div
                className="options"
                role="radiogroup"
                aria-labelledby={`${definition.type}-q-${qIndex}`}
              >
                {SCREENING_RESPONSE_OPTIONS.map((opt) => {
                  const selected = answers[qIndex] === opt.value;
                  return (
                    <label
                      key={opt.value}
                      className={`option${selected ? " selected" : ""}`}
                    >
                      <input
                        type="radio"
                        name={`${definition.type}-q-${qIndex + 1}`}
                        value={opt.value}
                        checked={selected}
                        onChange={() => handleSelect(qIndex, opt.value)}
                      />
                      <span>{opt.label}</span>
                    </label>
                  );
                })}
              </div>
              {showInlineSafety && (
                <div style={{ marginTop: "1rem" }}>
                  <SafetySupportCard urgent />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "center" }}>
        <button type="submit" className="btn btn-success btn-lg" disabled={submitting}>
          {submitting ? (
            <>
              <Loader2 size={17} className="spinner" aria-hidden="true" />
              Calculating...
            </>
          ) : (
            "Calculate Results"
          )}
        </button>
        <button type="button" className="btn btn-secondary" onClick={handleReset}>
          <RotateCcw size={15} aria-hidden="true" />
          Clear
        </button>
        <span className="field-helper">
          Not a clinical diagnosis. Saved only with your consent.
        </span>
      </div>
    </form>
  );
}
