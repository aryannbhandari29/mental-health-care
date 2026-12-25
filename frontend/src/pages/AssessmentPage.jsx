import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  RotateCcw,
  Shield,
} from "lucide-react";
import {
  ASSESSMENT_STEPS,
  buildPredictionPayload,
  createInitialFormValues,
  validateAllSteps,
  validateStep,
} from "../config/assessmentSchema";
import { runPrediction } from "../services/api";
import DisclaimerBanner from "../components/DisclaimerBanner";
import StatusAlert from "../components/StatusAlert";

export default function AssessmentPage({ onPredictionComplete }) {
  const navigate = useNavigate();
  const [stepIndex, setStepIndex] = useState(0);
  const [values, setValues] = useState(() => createInitialFormValues());
  const [errors, setErrors] = useState({});
  const [completedSteps, setCompletedSteps] = useState(() => new Set());
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState("");

  const currentStep = ASSESSMENT_STEPS[stepIndex];
  const isLastStep = stepIndex === ASSESSMENT_STEPS.length - 1;
  const progressPercent = ((stepIndex + 1) / ASSESSMENT_STEPS.length) * 100;

  function handleChange(fieldName, value) {
    setValues((prev) => ({ ...prev, [fieldName]: value }));
    if (errors[fieldName]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[fieldName];
        return next;
      });
    }
    if (apiError) setApiError("");
  }

  function handleNext() {
    const stepErrors = validateStep(stepIndex, values);
    if (Object.keys(stepErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...stepErrors }));
      return;
    }
    setCompletedSteps((prev) => new Set(prev).add(stepIndex));
    setStepIndex((prev) => Math.min(prev + 1, ASSESSMENT_STEPS.length - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleBack() {
    setStepIndex((prev) => Math.max(prev - 1, 0));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleStepJump(targetIndex) {
    if (targetIndex <= stepIndex || completedSteps.has(targetIndex)) {
      setStepIndex(targetIndex);
      return;
    }
    const stepErrors = validateStep(stepIndex, values);
    if (Object.keys(stepErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...stepErrors }));
      return;
    }
    setCompletedSteps((prev) => new Set(prev).add(stepIndex));
    setStepIndex(targetIndex);
  }

  function handleReset() {
    setValues(createInitialFormValues());
    setErrors({});
    setCompletedSteps(new Set());
    setApiError("");
    setStepIndex(0);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setApiError("");

    if (!isLastStep) {
      handleNext();
      return;
    }

    const allErrors = validateAllSteps(values);
    if (Object.keys(allErrors).length > 0) {
      setErrors(allErrors);
      const firstInvalidStep = ASSESSMENT_STEPS.findIndex((step) =>
        step.fields.some((field) => Boolean(allErrors[field.name]))
      );
      if (firstInvalidStep >= 0) {
        setStepIndex(firstInvalidStep);
      }
      setApiError("Please complete all required fields before submitting.");
      return;
    }

    const payload = buildPredictionPayload(values);
    setSubmitting(true);
    try {
      const prediction = await runPrediction(payload);
      onPredictionComplete({
        prediction,
        assessmentData: payload,
      });
      navigate("/results");
    } catch (err) {
      setApiError(
        err.message || "Could not generate an estimate right now. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="assessment-shell">
      <div className="section-header" style={{ marginBottom: "0.25rem" }}>
        <span className="eyebrow">
          <Shield size={14} aria-hidden="true" />
          Anonymous &amp; Not Saved Automatically
        </span>
        <h1>Mental Health Assessment</h1>
        <p>
          Complete the workplace mental health check-in below to receive an
          informational Random Forest estimate. You decide afterward whether to save
          your record.
        </p>
      </div>

      <DisclaimerBanner title="Before you begin">
        These questions follow the public OSMI 2014 Mental Health in Tech survey. Your
        answers are only sent to the local Flask API to calculate an informational
        estimate and are <strong>never</strong> written to the database without your
        explicit consent on the next screen.
      </DisclaimerBanner>

      <div className="stepper" role="tablist" aria-label="Assessment steps">
        {ASSESSMENT_STEPS.map((step, idx) => {
          const isActive = idx === stepIndex;
          const isDone = completedSteps.has(idx) && !isActive;
          return (
            <button
              key={step.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`stepper-btn${isActive ? " active" : ""}${isDone ? " done" : ""}`}
              onClick={() => handleStepJump(idx)}
            >
              <span className="stepper-index" style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem" }}>
                {isDone && <Check size={13} aria-hidden="true" />}
                Step {idx + 1}
              </span>
              <span className="stepper-label">{step.title}</span>
            </button>
          );
        })}
      </div>

      <div className="progress-track" aria-label={`Step ${stepIndex + 1} of ${ASSESSMENT_STEPS.length}`}>
        <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
      </div>

      {apiError && (
        <StatusAlert variant="error" title="Could not complete request" message={apiError} />
      )}

      <form className="card card-elevated" onSubmit={handleSubmit} noValidate>
        <div style={{ marginBottom: "1.35rem" }}>
          <h2 style={{ fontSize: "1.3rem" }}>{currentStep.title}</h2>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.93rem", marginTop: "0.25rem" }}>
            {currentStep.description}
          </p>
        </div>

        <div className="form-fields">
          {currentStep.fields.map((field) => {
            const value = values[field.name];
            const errorMsg = errors[field.name];
            const inputId = `field-${field.name}`;

            return (
              <div className="field-group" key={field.name}>
                {field.type === "radio" ? (
                  <span className="field-label" id={inputId}>
                    {field.label}
                    {!field.required && <span className="field-optional">(Optional)</span>}
                  </span>
                ) : (
                  <label className="field-label" htmlFor={inputId}>
                    {field.label}
                    {!field.required && <span className="field-optional">(Optional)</span>}
                  </label>
                )}

                {field.type === "number" && (
                  <input
                    id={inputId}
                    type="number"
                    min={field.min}
                    max={field.max}
                    step={1}
                    placeholder={field.placeholder}
                    value={value}
                    onChange={(e) => handleChange(field.name, e.target.value)}
                    className={`text-input${errorMsg ? " input-invalid" : ""}`}
                    aria-invalid={Boolean(errorMsg)}
                  />
                )}

                {field.type === "select" && (
                  <select
                    id={inputId}
                    value={value}
                    onChange={(e) => handleChange(field.name, e.target.value)}
                    className={`select-input${errorMsg ? " input-invalid" : ""}`}
                    aria-invalid={Boolean(errorMsg)}
                  >
                    <option value="">
                      {field.allowSkip
                        ? field.skipLabel || "Leave blank"
                        : "Select an option..."}
                    </option>
                    {field.options.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                )}

                {field.type === "radio" && (
                  <div className="option-grid" role="radiogroup" aria-labelledby={inputId}>
                    {field.options.map((opt) => {
                      const selected = value === opt.value;
                      return (
                        <label
                          key={opt.value}
                          className={`option-pill${selected ? " selected" : ""}`}
                        >
                          <input
                            type="radio"
                            name={field.name}
                            value={opt.value}
                            checked={selected}
                            onChange={() => handleChange(field.name, opt.value)}
                          />
                          {opt.label}
                        </label>
                      );
                    })}
                    {field.allowSkip && (
                      <label className={`option-pill${value === "" ? " selected" : ""}`}>
                        <input
                          type="radio"
                          name={field.name}
                          value=""
                          checked={value === ""}
                          onChange={() => handleChange(field.name, "")}
                        />
                        {field.skipLabel || "Skip"}
                      </label>
                    )}
                  </div>
                )}

                {field.helper && <span className="field-helper">{field.helper}</span>}
                {errorMsg && (
                  <span className="field-error" role="alert">
                    {errorMsg}
                  </span>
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
            Clear Form
          </button>

          <div className="form-actions-right">
            {stepIndex > 0 && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleBack}
                disabled={submitting}
              >
                <ArrowLeft size={16} aria-hidden="true" />
                Back
              </button>
            )}

            {isLastStep ? (
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 size={17} className="spinner" aria-hidden="true" />
                    Generating Estimate...
                  </>
                ) : (
                  <>
                    Get Informational Estimate
                    <ArrowRight size={17} aria-hidden="true" />
                  </>
                )}
              </button>
            ) : (
              <button type="submit" className="btn btn-primary">
                Continue
                <ArrowRight size={17} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
