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
      // Optional section remains quiet if offline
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
      const duration = Math.max(
        10,
        elapsedSeconds || cyclesCompleted * getCycleSeconds(exercise)
      );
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
      setToast({ variant: "success", message: "Session removed." });
      await loadSessions();
    } catch (err) {
      setError(err.message || "Could not delete session.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="Breathing Exercises"
        description="Choose a calming rhythm and follow the gentle expanding circle to slow your breath."
      />

      <div className="grid-3">
        {Object.values(BREATHING_EXERCISES).map((item) => (
          <button
            key={item.id}
            type="button"
            className={`card exercise-card${item.id === exerciseKey ? " active" : ""}`}
            onClick={() => {
              setExerciseKey(item.id);
              resetSession(item.id);
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", width: "100%", alignItems: "center" }}>
              <strong>{item.name}</strong>
              <span className="badge badge-lavender">{item.patternLabel}</span>
            </div>
            <p>{item.description}</p>
          </button>
        ))}
      </div>

      <section className="card card-elevated breathing-stage">
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.65rem", justifyContent: "center", alignItems: "center" }}>
          <label className="chat-region">
            Session length:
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
            Cycle {Math.min(cyclesCompleted + (status === "completed" ? 0 : 1), targetCycles)} of {targetCycles}
          </span>
          <span className="badge badge-neutral">Timer: {elapsedSeconds}s</span>
        </div>

        <div className="breathing-circle-wrap">
          <div className="breathing-halo" />
          <div
            className={`breathing-circle ${phaseClass}`}
            style={{
              transitionDuration: status === "running" ? `${currentPhase.seconds}s` : "0.6s",
            }}
          >
            {status === "completed" ? (
              <div className="breathing-circle-inner">
                <CheckCircle2 size={34} aria-hidden="true" />
                <strong>Complete</strong>
              </div>
            ) : (
              <div className="breathing-circle-inner">
                <span className="breathing-phase-label">
                  {status === "idle"
                    ? "Ready"
                    : status === "paused"
                    ? "Paused"
                    : currentPhase.label}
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
            ? `Well done completing ${cyclesCompleted} cycles of ${exercise.name}. Take a moment to notice how you feel.`
            : status === "idle"
            ? "Find a comfortable posture and press Start when you are ready."
            : currentPhase.instruction}
        </p>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.7rem", justifyContent: "center" }}>
          {status === "idle" && (
            <button type="button" className="btn btn-primary btn-lg" onClick={() => setStatus("running")}>
              <Play size={18} aria-hidden="true" />
              Start
            </button>
          )}
          {status === "running" && (
            <button type="button" className="btn btn-secondary btn-lg" onClick={() => setStatus("paused")}>
              <Pause size={18} aria-hidden="true" />
              Pause
            </button>
          )}
          {status === "paused" && (
            <button type="button" className="btn btn-primary btn-lg" onClick={() => setStatus("running")}>
              <Play size={18} aria-hidden="true" />
              Resume
            </button>
          )}
          <button type="button" className="btn btn-ghost btn-lg" onClick={() => resetSession(exerciseKey)}>
            <RotateCcw size={17} aria-hidden="true" />
            Reset
          </button>
        </div>
      </section>

      {cyclesCompleted >= 1 && !savedFlag && (
        <section className="card">
          <div className="consent-box" style={{ background: "transparent", border: "none", padding: 0 }}>
            <h2 style={{ fontSize: "1.08rem" }}>
              Save completed session? ({cyclesCompleted} cycles · {Math.max(10, elapsedSeconds)}s)
            </h2>
            {error && <StatusAlert variant="error" message={error} />}
            <label className="consent-checkbox">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              <span>I consent to saving this session to my wellness history.</span>
            </label>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ width: "fit-content" }}
              disabled={!consent || saving}
              onClick={handleSave}
            >
              {saving ? (
                <>
                  <Loader2 size={15} className="spinner" aria-hidden="true" />
                  Saving...
                </>
              ) : (
                <>
                  <ShieldCheck size={15} aria-hidden="true" />
                  Save Session
                </>
              )}
            </button>
          </div>
        </section>
      )}

      {sessions.length > 0 && (
        <section>
          <div className="section-heading">
            <h2>Recent Breathing Sessions ({sessions.length})</h2>
          </div>
          <div className="record-list">
            {sessions.map((item) => {
              const ex = BREATHING_EXERCISES[item.exercise_type];
              return (
                <article key={item.id} className="card">
                  <div className="record-header">
                    <div className="record-title-row">
                      <strong>{ex ? ex.name : item.exercise_type}</strong>
                      <span className="badge badge-mint">{item.cycles_completed} cycles</span>
                      <span className="badge badge-neutral">{item.duration_seconds}s</span>
                      <span className="record-meta" style={{ marginTop: 0 }}>
                        {formatTimestamp(item.created_at)}
                      </span>
                    </div>
                    <ConfirmDeleteButton
                      onConfirm={() => handleDelete(item.id)}
                      loading={deletingId === item.id}
                      itemName="this breathing session"
                    />
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <NotificationToast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
