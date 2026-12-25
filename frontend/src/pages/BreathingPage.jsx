import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Wind,
} from "lucide-react";
import ConfirmDeleteButton from "../components/ConfirmDeleteButton";
import { BREATHING_EXERCISES, getCycleSeconds } from "../config/wellnessConfig";
import {
  deleteBreathingSessionById,
  fetchBreathingSessions,
  saveBreathingSession,
} from "../services/api";
import StatusAlert from "../components/StatusAlert";

function formatTimestamp(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export default function BreathingPage() {
  const [exerciseKey, setExerciseKey] = useState("box");
  const [targetCycles, setTargetCycles] = useState(4);

  const [status, setStatus] = useState("idle"); // idle | running | paused | completed
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(BREATHING_EXERCISES.box.phases[0].seconds);
  const [cyclesCompleted, setCyclesCompleted] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState("");
  const [error, setError] = useState("");

  const [sessions, setSessions] = useState([]);
  const [deletingId, setDeletingId] = useState(null);

  const exercise = BREATHING_EXERCISES[exerciseKey];
  const currentPhase = exercise.phases[phaseIndex] || exercise.phases[0];

  const loadSessions = useCallback(async () => {
    try {
      const data = await fetchBreathingSessions(10);
      setSessions(Array.isArray(data?.sessions) ? data.sessions : []);
    } catch {
      // Non-blocking on initial mount if backend is offline
    }
  }, []);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  function resetSession(nextExerciseKey = exerciseKey) {
    const nextExercise = BREATHING_EXERCISES[nextExerciseKey];
    setStatus("idle");
    setPhaseIndex(0);
    setSecondsLeft(nextExercise.phases[0].seconds);
    setCyclesCompleted(0);
    setElapsedSeconds(0);
    setConsent(false);
    setSavedNotice("");
    setError("");
  }

  function handleSelectExercise(nextKey) {
    setExerciseKey(nextKey);
    resetSession(nextKey);
  }

  useEffect(() => {
    if (status !== "running") return undefined;

    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;

        const nextPhaseIndex = phaseIndex + 1;
        if (nextPhaseIndex < exercise.phases.length) {
          setPhaseIndex(nextPhaseIndex);
          return exercise.phases[nextPhaseIndex].seconds;
        }

        const nextCycleCount = cyclesCompleted + 1;
        setCyclesCompleted(nextCycleCount);
        setPhaseIndex(0);
        if (nextCycleCount >= targetCycles) {
          setStatus("completed");
          return 0;
        }
        return exercise.phases[0].seconds;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [status, phaseIndex, cyclesCompleted, targetCycles, exercise]);

  const circlePhaseClass =
    status === "running" || status === "paused"
      ? currentPhase.key === "inhale"
        ? "expand"
        : currentPhase.key === "exhale"
        ? "contract"
        : currentPhase.key === "hold"
        ? "hold-in"
        : "hold-out"
      : "rest";

  async function handleSaveSession() {
    if (!consent || saving || cyclesCompleted < 1) return;
    setSaving(true);
    setError("");
    setSavedNotice("");
    try {
      const duration = Math.max(10, elapsedSeconds || cyclesCompleted * getCycleSeconds(exercise));
      await saveBreathingSession({
        consent: true,
        exerciseType: exercise.id,
        durationSeconds: duration,
        cyclesCompleted,
      });
      setSavedNotice("Completed breathing session saved locally.");
      setConsent(false);
      await loadSessions();
    } catch (err) {
      setError(err.message || "Could not save breathing session.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    setDeletingId(id);
    setError("");
    try {
      await deleteBreathingSessionById(id);
      await loadSessions();
    } catch (err) {
      setError(err.message || "Failed to delete breathing session.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="wellness-page">
      <div className="section-header" style={{ marginBottom: "1rem" }}>
        <span className="eyebrow">
          <Wind size={14} aria-hidden="true" />
          Guided Calm &amp; Reset
        </span>
        <h1>Breathing Exercises</h1>
        <p>
          Follow a gentle visual pace to slow your breath and unwind tension. Saving
          a completed session is completely optional.
        </p>
      </div>

      <div className="grid-3">
        {Object.values(BREATHING_EXERCISES).map((item) => {
          const active = item.id === exerciseKey;
          return (
            <button
              key={item.id}
              type="button"
              className={`card exercise-select-card${active ? " active" : ""}`}
              onClick={() => handleSelectExercise(item.id)}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
                <strong>{item.name}</strong>
                <span className="badge badge-sage">{item.patternLabel}</span>
              </div>
              <p>{item.description}</p>
            </button>
          );
        })}
      </div>

      <section className="card card-elevated breathing-stage">
        <div className="breathing-meta-bar">
          <label className="chat-location-control">
            Target cycles:
            <select
              value={targetCycles}
              onChange={(e) => {
                setTargetCycles(Number(e.target.value));
                resetSession(exerciseKey);
              }}
              className="chat-location-select"
              disabled={status === "running"}
            >
              {[3, 4, 6, 8].map((count) => (
                <option key={count} value={count}>
                  {count} cycles (~{count * getCycleSeconds(exercise)}s)
                </option>
              ))}
            </select>
          </label>
          <span className="badge badge-slate">
            Cycle {Math.min(cyclesCompleted + (status === "completed" ? 0 : 1), targetCycles)} of {targetCycles}
          </span>
          <span className="badge badge-slate">Elapsed: {elapsedSeconds}s</span>
        </div>

        <div className="breathing-circle-wrap">
          <div className="breathing-halo" />
          <div
            className={`breathing-circle ${circlePhaseClass}`}
            style={{
              transitionDuration:
                status === "running" ? `${currentPhase.seconds}s` : "0.6s",
            }}
          >
            {status === "completed" ? (
              <div className="breathing-circle-inner">
                <CheckCircle2 size={32} aria-hidden="true" />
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

        <p className="breathing-instruction">
          {status === "completed"
            ? `Great job completing ${cyclesCompleted} cycles of ${exercise.name}. Notice how your shoulders and jaw feel.`
            : status === "idle"
            ? "Press Start when you're settled. Sit comfortably and let your breath move gently."
            : currentPhase.instruction}
        </p>

        <div className="breathing-controls">
          {status === "idle" && (
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={() => setStatus("running")}
            >
              <Play size={18} aria-hidden="true" />
              Start
            </button>
          )}
          {status === "running" && (
            <button
              type="button"
              className="btn btn-secondary btn-lg"
              onClick={() => setStatus("paused")}
            >
              <Pause size={18} aria-hidden="true" />
              Pause
            </button>
          )}
          {status === "paused" && (
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={() => setStatus("running")}
            >
              <Play size={18} aria-hidden="true" />
              Resume
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-lg"
            onClick={() => resetSession(exerciseKey)}
          >
            <RotateCcw size={17} aria-hidden="true" />
            Reset
          </button>
        </div>
      </section>

      {cyclesCompleted >= 1 && (
        <section className="card consent-card">
          <h2 style={{ fontSize: "1.12rem" }}>
            Save this completed session? ({cyclesCompleted} cycle{cyclesCompleted === 1 ? "" : "s"}, {Math.max(10, elapsedSeconds)}s)
          </h2>
          {savedNotice && <StatusAlert variant="success" message={savedNotice} />}
          {error && <StatusAlert variant="error" message={error} />}
          {!savedNotice && (
            <>
              <label className="consent-checkbox">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                <span>
                  I give explicit consent to log this completed breathing session to my
                  local wellness dashboard.
                </span>
              </label>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ width: "fit-content" }}
                disabled={!consent || saving}
                onClick={handleSaveSession}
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
            </>
          )}
        </section>
      )}

      <section className="wellness-section">
        <h2 style={{ fontSize: "1.2rem", marginBottom: "0.75rem" }}>
          Saved Breathing Sessions ({sessions.length})
        </h2>
        {sessions.length === 0 ? (
          <div className="card empty-state">
            <p>No saved breathing sessions yet.</p>
          </div>
        ) : (
          <div className="history-list">
            {sessions.map((item) => {
              const ex = BREATHING_EXERCISES[item.exercise_type];
              const isDeleting = deletingId === item.id;
              return (
                <article key={item.id} className="card">
                  <div className="history-card-header">
                    <div className="history-card-title">
                      <strong>{ex ? ex.name : item.exercise_type}</strong>
                      <span className="badge badge-sage">{item.cycles_completed} cycles</span>
                      <span className="badge badge-slate">{item.duration_seconds}s</span>
                      <span className="history-meta" style={{ marginTop: 0 }}>
                        {formatTimestamp(item.created_at)}
                      </span>
                    </div>
                    <div className="history-card-actions">
                      <ConfirmDeleteButton
                        onConfirm={() => handleDelete(item.id)}
                        loading={isDeleting}
                        itemName={`breathing session #${item.id}`}
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
