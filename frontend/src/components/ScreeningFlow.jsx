import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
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
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState(() => Array(questionCount).fill(null));
  const [stepError, setStepError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState("");
  const [result, setResult] = useState(null);

  const [consentChecked, setConsentChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [savedRecord, setSavedRecord] = useState(null);

  const currentQuestion = definition.questions[currentIndex];
  const currentValue = answers[currentIndex];
  const answeredCount = answers.filter((v) => v !== null).length;
  const progressPercent = (answeredCount / questionCount) * 100;
  const isLast = currentIndex === questionCount - 1;
  const isSafetyItem =
    definition.hasSafetyItem && currentIndex === definition.safetyQuestionIndex;
  const showInlineSafety =
    isSafetyItem && currentValue !== null && currentValue > 0;

  function handleSelect(value) {
    setAnswers((prev) => {
      const next = [...prev];
      next[currentIndex] = value;
      return next;
    });
    setStepError("");
    if (apiError) setApiError("");
  }

  function handleNext() {
    if (currentValue === null) {
      setStepError("Please choose an answer before continuing.");
      return;
    }
    setStepError("");
    setCurrentIndex((prev) => Math.min(prev + 1, questionCount - 1));
  }

  function handlePrevious() {
    setStepError("");
    setCurrentIndex((prev) => Math.max(prev - 1, 0));
  }

  function handleReset() {
    setCurrentIndex(0);
    setAnswers(Array(questionCount).fill(null));
    setStepError("");
    setApiError("");
    setResult(null);
    setConsentChecked(false);
    setSaveError("");
    setSavedRecord(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit() {
    if (currentValue === null) {
      setStepError("Please choose an answer for this final question.");
      return;
    }
    const firstMissing = answers.findIndex((v) => v === null);
    if (firstMissing >= 0) {
      setCurrentIndex(firstMissing);
      setStepError("Please answer this question before submitting.");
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
      setApiError(
        err.message || "We could not calculate your score right now. Please try again."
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
      onScreeningSaved?.({ type: definition.type, record: created });
    } catch (err) {
      setSaveError(
        err.message || "We could not save this assessment right now. Please try again."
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
    const bandChartData = definition.severityBands.map((band) => {
      const isCurrent =
        result.total_score >= band.min && result.total_score <= band.max;
      return {
        name: band.label.replace(" depression", "").replace(" anxiety", ""),
        range: `${band.min}–${band.max}`,
        value: isCurrent ? Math.max(result.total_score, 1) : 0,
        active: isCurrent,
        cap: band.max,
      };
    });

    return (
      <div className="assessment-wrap">
        <PageHeader
          badge={<span className="badge badge-lavender">{definition.name} Summary</span>}
          title={`${definition.fullName} Results`}
          description="A personal reflection based on your responses over the past two weeks."
        />

        {result.safety_flagged && (
          <SafetySupportCard
            urgent
            message={result.safety_message}
            resources={result.safety_resources}
          />
        )}

        <section className="card card-elevated">
          <div className="score-hero">
            <div>
              <span className="metric-label">Your Screening Score</span>
              <div className={`score-big tone-${tone}`} style={{ marginTop: "0.3rem" }}>
                {result.total_score}
                <span> / {result.max_score}</span>
              </div>
              <div style={{ marginTop: "0.65rem", display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                <span
                  className={`badge ${
                    tone === "danger"
                      ? "badge-danger"
                      : tone === "warm"
                      ? "badge-peach"
                      : "badge-mint"
                  }`}
                >
                  {result.severity}
                </span>
                {savedRecord && (
                  <span className="badge badge-lavender">
                    <ShieldCheck size={13} aria-hidden="true" />
                    Saved to History
                  </span>
                )}
              </div>
            </div>

            <div style={{ minWidth: "220px", flex: "1 1 240px" }}>
              <div className="progress-track" style={{ height: "12px" }}>
                <div
                  className={`progress-fill ${
                    tone === "danger" ? "danger" : tone === "warm" ? "peach" : "mint"
                  }`}
                  style={{ width: `${gaugePercent}%` }}
                />
              </div>
              <p style={{ fontSize: "0.82rem", color: "var(--text-muted)", marginTop: "0.45rem" }}>
                This score is a helpful check-in indicator, not a clinical diagnosis.
              </p>
            </div>
          </div>

          <div className="grid-2" style={{ marginTop: "1.4rem", paddingTop: "1.2rem", borderTop: "1px solid var(--border)" }}>
            <div>
              <h3 style={{ fontSize: "0.96rem", marginBottom: "0.35rem" }}>
                What this range means
              </h3>
              <p style={{ fontSize: "0.9rem", color: "var(--text-secondary)" }}>
                {result.explanation}
              </p>
            </div>
            <div>
              <h3 style={{ fontSize: "0.96rem", marginBottom: "0.35rem" }}>
                Supportive guidance
              </h3>
              <p style={{ fontSize: "0.9rem", color: "var(--text-secondary)" }}>
                {result.guidance}
              </p>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="section-heading">
            <div>
              <h2>Score Range Overview</h2>
              <p>Standard {definition.name} severity ranges</p>
            </div>
          </div>
          <div className="chart-box-sm">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bandChartData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ececf4" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#586075" }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, result.max_score]} tick={{ fontSize: 12, fill: "#85899A" }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(_, __, item) =>
                    item?.payload?.active
                      ? [`Your score: ${result.total_score}`, `Range ${item.payload.range}`]
                      : [`Range ${item.payload.range}`, "Reference"]
                  }
                  contentStyle={{ borderRadius: "12px", border: "1px solid #e9eaf3" }}
                />
                <Bar dataKey="cap" radius={[10, 10, 0, 0]} maxBarSize={56}>
                  {bandChartData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={entry.active ? "#8B7BE8" : "#ECECF5"}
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
                  <strong>
                    {band.min}–{band.max}
                  </strong>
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
        </section>

        {!result.safety_flagged && (
          <SafetySupportCard resources={result.safety_resources} />
        )}

        <section className="card">
          <div className="section-heading" style={{ marginBottom: "0.75rem" }}>
            <div>
              <h2>Save to Your History?</h2>
              <p>Keep this result in your progress timeline only if you choose to.</p>
            </div>
          </div>

          {savedRecord ? (
            <StatusAlert
              variant="success"
              title="Saved to History & Progress"
              message={`Your ${definition.name} result is saved and can be reviewed or deleted anytime.`}
            >
              <div style={{ marginTop: "0.5rem" }}>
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
                  I understand this is a screening reflection (not a medical diagnosis)
                  and consent to saving my {definition.name} responses and score.
                </span>
              </label>

              {saveError && (
                <StatusAlert variant="error" message={saveError} />
              )}

              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.65rem" }}>
                <button
                  type="button"
                  className="btn btn-primary"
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
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleReset}
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  Retake
                </button>
              </div>
            </div>
          )}
        </section>

        <p className="field-helper" style={{ textAlign: "center" }}>
          Screening reference: {definition.citation}
        </p>
      </div>
    );
  }

  return (
    <div className="assessment-wrap">
      <PageHeader
        badge={<span className="badge badge-lavender">{definition.name} Screening</span>}
        title={definition.fullName}
        description={definition.subtitle}
      />

      <div className="card assessment-progress-card">
        <div className="assessment-progress-meta">
          <span>
            Question {currentIndex + 1} of {questionCount}
          </span>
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
        <div className="question-dots" aria-label="Jump to question">
          {definition.questions.map((_, idx) => (
            <button
              key={idx}
              type="button"
              className={`question-dot${
                idx === currentIndex
                  ? " current"
                  : answers[idx] !== null
                  ? " answered"
                  : ""
              }`}
              onClick={() => {
                setStepError("");
                setCurrentIndex(idx);
              }}
              aria-label={`Go to question ${idx + 1}`}
            />
          ))}
        </div>
      </div>

      {apiError && <StatusAlert variant="error" message={apiError} />}

      <div className="card card-elevated question-stage">
        <div className="question-timeframe">{definition.timeframe}</div>

        <h2 className="question-text" id={`${definition.type}-question-label`}>
          {currentIndex + 1}. {currentQuestion}
        </h2>

        <div
          className="answer-cards"
          role="radiogroup"
          aria-labelledby={`${definition.type}-question-label`}
        >
          {SCREENING_RESPONSE_OPTIONS.map((opt) => {
            const selected = currentValue === opt.value;
            return (
              <label
                key={opt.value}
                className={`answer-card${selected ? " selected" : ""}`}
              >
                <input
                  type="radio"
                  name={`${definition.type}-q-${currentIndex + 1}`}
                  value={opt.value}
                  checked={selected}
                  onChange={() => handleSelect(opt.value)}
                />
                <span className="answer-score-pill">{opt.value}</span>
                <span>{opt.label}</span>
              </label>
            );
          })}
        </div>

        {showInlineSafety && <SafetySupportCard urgent />}

        {stepError && (
          <span className="field-error" role="alert">
            {stepError}
          </span>
        )}

        <div className="stage-nav">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handlePrevious}
            disabled={currentIndex === 0 || submitting}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Previous
          </button>

          {isLast ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSubmit}
              disabled={submitting}
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="spinner" aria-hidden="true" />
                  Calculating...
                </>
              ) : (
                <>
                  See My Results
                  <ArrowRight size={16} aria-hidden="true" />
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleNext}
            >
              Next Question
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <p className="field-helper" style={{ textAlign: "center" }}>
        This validated screening tool supports self-reflection and is not a clinical diagnosis.
        Results are saved only with your consent.
      </p>
    </div>
  );
}
