import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { BREATHING_EXERCISES, getCycleSeconds } from "../config/wellnessConfig";
import {
  deleteBreathingSessionById,
  fetchBreathingSessions,
  saveBreathingSession,
} from "../services/api";
import ConfirmDeleteButton from "../components/ConfirmDeleteButton";
import NotificationToast from "../components/NotificationToast";
import PageHeader from "../components/PageHeader";
import StatusAlert from "../components/StatusAlert";

function formatTimestamp(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export default function BreathingPage() {
  const [exerciseKey, setExerciseKey] = useState("box");
  const [targetCycles, setTargetCycles] = useState(4);

  const [status, setStatus] = useState("idle");
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(BREATHING_EXERCISES.box.phases[0].seconds);
  const [cyclesCompleted, setCyclesCompleted] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);
  const [savedFlag, setSavedFlag] = useState(false);

  const [sessions, setSessions] = useState([]);
  const [deletingId, setDeletingId] = useState(null);

  const exercise = BREATHING_EXERCISES[exerciseKey];
  const currentPhase = exercise.phases[phaseIndex] || exercise.phases[0];

  const loadSessions = useCallback(async () => {
    try {
      const data = await fetchBreathingSessions(10);
      setSessions(Array.isArray(data?.sessions) ? data.sessions : []);
    } catch {
      // Quiet if offline
    }
  }, []);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  function resetSession(nextKey = exerciseKey) {
    const nextEx = BREATHING_EXERCISES[nextKey];
    setStatus("idle");
    setPhaseIndex(0);
    setSecondsLeft(nextEx.phases[0].seconds);
    setCyclesCompleted(0);
    setElapsedSeconds(0);
    setConsent(false);
    setSavedFlag(false);
    setError("");
  }

  useEffect(() => {
    if (status !== "running") return undefined;

    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;
        const nextPhaseIdx = phaseIndex + 1;
        if (nextPhaseIdx < exercise.phases.length) {
          setPhaseIndex(nextPhaseIdx);
          return exercise.phases[nextPhaseIdx].seconds;
        }
        const nextCycle = cyclesCompleted + 1;
        setCyclesCompleted(nextCycle);
        setPhaseIndex(0);
        if (nextCycle >= targetCycles) {
          setStatus("completed");
          return 0;
        }
        return exercise.phases[0].seconds;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [status, phaseIndex, cyclesCompleted, targetCycles, exercise]);

  const phaseClass =
    status === "running" || status === "paused"
      ? currentPhase.key === "inhale"
        ? "expand"
        : currentPhase.key === "exhale"
        ? "contract"
        : currentPhase.key === "hold"
        ? "hold-in"
        : "hold-out"
      : "rest";

  async function handleSave() {
    if (!consent || saving || cyclesCompleted < 1) return;
    setSaving(true);
    setError("");
    try {
      const duration = Math.max(10, elapsedSeconds || cyclesCompleted * getCycleSeconds(exercise));
      await saveBreathingSession({
        consent: true,
        exerciseType: exercise.id,
        durationSeconds: duration,
        cyclesCompleted,
      });
      setSavedFlag(true);
      setToast({ variant: "success", message: "Breathing session saved." });
      await loadSessions();
    } catch (err) {
      setError(err.message || "Could not save this session.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    setDeletingId(id);
    try {
      await deleteBreathingSessionById(id);
      setToast({ variant: "success", message: "Session deleted." });
      await loadSessions();
    } catch (err) {
      setError(err.message || "Could not delete session.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="card page-stack">
      <PageHeader
        title="Breathing Exercises"
        description="Follow the circle. Breathe in as it grows, hold as it pauses, breathe out as it shrinks."
      />

      <div className="grid-3">
        {Object.values(BREATHING_EXERCISES).map((item) => (
          <button
            key={item.id}
            type="button"
            className={`exercise-card${item.id === exerciseKey ? " active" : ""}`}
            onClick={() => {
              setExerciseKey(item.id);
              resetSession(item.id);
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", width: "100%", alignItems: "center", gap: "0.5rem" }}>
              <strong>{item.name}</strong>
              <span className="badge badge-primary">{item.patternLabel}</span>
            </div>
            <p>{item.description}</p>
          </button>
        ))}
      </div>

      <div className="breathing-stage">
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.65rem", justifyContent: "center", alignItems: "center" }}>
          <label className="chat-region">
            Length:
            <select
              value={targetCycles}
              onChange={(e) => {
                setTargetCycles(Number(e.target.value));
                resetSession(exerciseKey);
              }}
              disabled={status === "running"}
            >
              {[3, 4, 6, 8].map((count) => (
                <option key={count} value={count}>
                  {count} cycles (~{count * getCycleSeconds(exercise)}s)
                </option>
              ))}
            </select>
          </label>
          <span className="badge badge-neutral">
            Cycle {Math.min(cyclesCompleted + (status === "completed" ? 0 : 1), targetCycles)} / {targetCycles}
          </span>
          <span className="badge badge-neutral">{elapsedSeconds}s</span>
        </div>

        <div className="breathing-circle-wrap">
          <div
            className={`breathing-circle ${phaseClass}`}
            style={{ transitionDuration: status === "running" ? `${currentPhase.seconds}s` : "0.6s" }}
          >
            {status === "completed" ? (
              <div className="breathing-circle-inner">
                <CheckCircle2 size={34} aria-hidden="true" />
                <strong>Done</strong>
              </div>
            ) : (
              <div className="breathing-circle-inner">
                <span className="breathing-phase-label">
                  {status === "idle" ? "Ready" : status === "paused" ? "Paused" : currentPhase.label}
                </span>
                <strong className="breathing-seconds">
                  {status === "idle" ? exercise.patternLabel : secondsLeft}
                </strong>
              </div>
            )}
          </div>
        </div>

        <p style={{ maxWidth: "46ch", textAlign: "center", color: "var(--text-secondary)", fontSize: "0.96rem" }}>
          {status === "completed"
            ? `Well done completing ${cyclesCompleted} cycles of ${exercise.name}.`
            : status === "idle"
            ? "Find a comfortable posture and press Start when ready."
            : currentPhase.instruction}
        </p>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.65rem", justifyContent: "center" }}>
          {status === "idle" && (
            <button type="button" className="btn btn-success btn-lg" onClick={() => setStatus("running")}>
              <Play size={18} aria-hidden="true" />
              Start {exercise.name}
            </button>
          )}
          {status === "running" && (
            <button type="button" className="btn btn-primary btn-lg" onClick={() => setStatus("paused")}>
              <Pause size={18} aria-hidden="true" />
              Pause
            </button>
          )}
          {status === "paused" && (
            <button type="button" className="btn btn-success btn-lg" onClick={() => setStatus("running")}>
              <Play size={18} aria-hidden="true" />
              Resume
            </button>
          )}
          {status !== "idle" && (
            <button type="button" className="btn btn-secondary btn-lg" onClick={() => resetSession(exerciseKey)}>
              <RotateCcw size={17} aria-hidden="true" />
              Reset
            </button>
          )}
        </div>
      </div>

      {error && <StatusAlert variant="error" message={error} />}

      {cyclesCompleted >= 1 && !savedFlag && (
        <div className="consent-box">
          <label className="consent-checkbox">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>I consent to saving this completed breathing session to my history.</span>
          </label>
          <div>
            <button type="button" className="btn btn-success" disabled={!consent || saving} onClick={handleSave}>
              {saving ? (
                <>
                  <Loader2 size={16} className="spinner" aria-hidden="true" />
                  Saving...
                </>
              ) : (
                <>
                  <ShieldCheck size={16} aria-hidden="true" />
                  Save Session
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {sessions.length > 0 && (
        <div>
          <div className="section-heading">
            <h3>Session History ({sessions.length})</h3>
          </div>
          <div className="record-list">
            {sessions.map((s) => (
              <div key={s.id} className="journal-entry">
                <div className="record-header">
                  <div>
                    <strong>{BREATHING_EXERCISES[s.exercise_type]?.name || s.exercise_type}</strong>
                    <div className="record-meta">
                      {s.cycles_completed} cycles · {s.duration_seconds}s · {formatTimestamp(s.created_at)}
                    </div>
                  </div>
                  <ConfirmDeleteButton
                    onConfirm={() => handleDelete(s.id)}
                    loading={deletingId === s.id}
                    itemName="breathing session"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <NotificationToast toast={toast} onDismiss={() => setToast(null)} />
    </section>
  );
}
