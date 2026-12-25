import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Loader2,
  Minus,
  ShieldCheck,
  Smile,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  EMOTION_LABEL_MAP,
  MOOD_SCALE_LABELS,
  getTodayIsoDate,
} from "../config/wellnessConfig";
import {
  createMoodEntry,
  deleteMoodEntryById,
  fetchMoodEntries,
} from "../services/api";
import ConfirmDeleteButton from "../components/ConfirmDeleteButton";
import EmotionPicker from "../components/EmotionPicker";
import { SkeletonCard } from "../components/SkeletonCard";
import StatusAlert from "../components/StatusAlert";

function formatTrend(trend) {
  if (trend === "improving") return { label: "Improving", Icon: TrendingUp, cls: "trend-up" };
  if (trend === "declining") return { label: "Declining", Icon: TrendingDown, cls: "trend-down" };
  if (trend === "steady") return { label: "Steady", Icon: Minus, cls: "trend-flat" };
  return { label: "Need 2+ logs", Icon: Minus, cls: "trend-flat" };
}

export default function MoodPage() {
  const [range, setRange] = useState("week");
  const [moods, setMoods] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  const [entryDate, setEntryDate] = useState(() => getTodayIsoDate());
  const [moodScore, setMoodScore] = useState(null);
  const [emotions, setEmotions] = useState([]);
  const [note, setNote] = useState("");
  const [consent, setConsent] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  const loadMoods = useCallback(async (selectedRange) => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchMoodEntries(selectedRange);
      setMoods(Array.isArray(data?.moods) ? data.moods : []);
      setStats(data?.stats || null);
    } catch (err) {
      setError(err.message || "Unable to load mood entries.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMoods(range);
  }, [range, loadMoods]);

  const chartData = useMemo(() => {
    const byDate = {};
    moods.forEach((m) => {
      if (!byDate[m.entry_date]) byDate[m.entry_date] = [];
      byDate[m.entry_date].push(m.mood_score);
    });
    return Object.entries(byDate)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, scores]) => ({
        date: day.slice(5),
        fullDate: day,
        score: Number((scores.reduce((acc, s) => acc + s, 0) / scores.length).toFixed(2)),
      }));
  }, [moods]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!moodScore) {
      setError("Please select a mood score from 1 to 10.");
      return;
    }
    if (emotions.length === 0) {
      setError("Please select at least one emotion.");
      return;
    }
    if (!consent) {
      setError("Please check the consent box before saving your mood entry.");
      return;
    }

    setSubmitting(true);
    try {
      await createMoodEntry({
        consent: true,
        entryDate,
        moodScore,
        emotions,
        note,
      });
      setNotice("Mood entry saved locally.");
      setMoodScore(null);
      setEmotions([]);
      setNote("");
      setConsent(false);
      await loadMoods(range);
    } catch (err) {
      setError(err.message || "Could not save your mood entry.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id) {
    setDeletingId(id);
    setError("");
    setNotice("");
    try {
      await deleteMoodEntryById(id);
      setNotice(`Deleted mood entry #${id}.`);
      await loadMoods(range);
    } catch (err) {
      setError(err.message || "Failed to delete mood entry.");
    } finally {
      setDeletingId(null);
    }
  }

  const trendMeta = formatTrend(stats?.trend);
  const TrendIcon = trendMeta.Icon;

  return (
    <div className="wellness-page">
      <div className="section-header" style={{ marginBottom: "1rem" }}>
        <span className="eyebrow">
          <Smile size={14} aria-hidden="true" />
          Personal Mood Tracker
        </span>
        <h1>Daily Mood Logging</h1>
        <p>
          Check in with how you&apos;re feeling, spot weekly or monthly patterns, and
          keep full control over your saved entries.
        </p>
      </div>

      {notice && (
        <div style={{ marginBottom: "1rem" }}>
          <StatusAlert variant="success" message={notice} />
        </div>
      )}
      {error && (
        <div style={{ marginBottom: "1rem" }}>
          <StatusAlert variant="error" title="Could not complete action" message={error} />
        </div>
      )}

      <form className="card card-elevated" onSubmit={handleSubmit} noValidate>
        <h2 style={{ fontSize: "1.2rem", marginBottom: "1.1rem" }}>Log a Mood Check-In</h2>

        <div className="form-fields">
          <div className="field-group">
            <label className="field-label" htmlFor="mood-date">
              Date
            </label>
            <input
              id="mood-date"
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="text-input"
              style={{ maxWidth: "220px" }}
            />
          </div>

          <div className="field-group">
            <span className="field-label" id="mood-score-label">
              Mood Scale (1–10)
            </span>
            <div className="mood-scale-grid" role="radiogroup" aria-labelledby="mood-score-label">
              {Array.from({ length: 10 }, (_, idx) => idx + 1).map((val) => {
                const selected = moodScore === val;
                return (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={selected}
                    className={`mood-score-btn${selected ? " selected" : ""}`}
                    onClick={() => setMoodScore(val)}
                  >
                    <strong>{val}</strong>
                    <span>{MOOD_SCALE_LABELS[val]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="field-group">
            <span className="field-label" id="mood-emotions-label">
              Emotions
            </span>
            <EmotionPicker
              selected={emotions}
              onChange={setEmotions}
              labelId="mood-emotions-label"
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="mood-note">
              Optional Note <span className="field-optional">(Optional)</span>
            </label>
            <textarea
              id="mood-note"
              rows={2}
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Anything you'd like to remember about today..."
              className="chat-textarea"
            />
          </div>

          <div className="field-group">
            <label className="consent-checkbox">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              <span>
                I give explicit consent to save this mood log to my local SQLite
                database. I can delete it anytime.
              </span>
            </label>
          </div>
        </div>

        <div style={{ marginTop: "1rem" }}>
          <button type="submit" className="btn btn-primary" disabled={submitting || !consent}>
            {submitting ? (
              <>
                <Loader2 size={16} className="spinner" aria-hidden="true" />
                Saving...
              </>
            ) : (
              <>
                <ShieldCheck size={16} aria-hidden="true" />
                Save Mood Entry
              </>
            )}
          </button>
        </div>
      </form>

      <section className="wellness-section">
        <div className="history-toolbar" style={{ marginBottom: "1rem" }}>
          <h2 style={{ fontSize: "1.3rem" }}>Mood Trends &amp; Statistics</h2>
          <div className="filter-pills" style={{ marginBottom: 0 }}>
            {[
              { id: "week", label: "Weekly (7d)" },
              { id: "month", label: "Monthly (30d)" },
              { id: "all", label: "All Time" },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                className={`filter-pill${range === item.id ? " active" : ""}`}
                onClick={() => setRange(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="stats-strip-4">
            <SkeletonCard lines={2} showHeader={false} />
            <SkeletonCard lines={2} showHeader={false} />
            <SkeletonCard lines={2} showHeader={false} />
            <SkeletonCard lines={2} showHeader={false} />
          </div>
        ) : (
          <>
            <div className="stats-strip-4">
              <div className="card stat-card">
                <span className="stat-label">Average Mood</span>
                <span className="stat-value">
                  {stats?.average !== null && stats?.average !== undefined
                    ? `${stats.average} / 10`
                    : "—"}
                </span>
              </div>
              <div className="card stat-card">
                <span className="stat-label">Range (Min–Max)</span>
                <span className="stat-value">
                  {stats?.count > 0 ? `${stats.min}–${stats.max}` : "—"}
                </span>
              </div>
              <div className="card stat-card">
                <span className="stat-label">Trend</span>
                <span className={`stat-value ${trendMeta.cls}`} style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", fontSize: "1.15rem" }}>
                  <TrendIcon size={18} aria-hidden="true" />
                  {trendMeta.label}
                </span>
              </div>
              <div className="card stat-card">
                <span className="stat-label">Top Emotion</span>
                <span className="stat-value" style={{ fontSize: "1.15rem" }}>
                  {stats?.top_emotions?.[0]
                    ? EMOTION_LABEL_MAP[stats.top_emotions[0].emotion] ||
                      stats.top_emotions[0].emotion
                    : "—"}
                </span>
              </div>
            </div>

            {chartData.length > 0 && (
              <div className="card chart-card" style={{ marginBottom: "1.25rem" }}>
                <h3>Daily Average Mood</h3>
                <div className="chart-box">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 14, right: 24, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4ece7" />
                      <XAxis dataKey="date" tick={{ fontSize: 12, fill: "#4c615c" }} />
                      <YAxis domain={[1, 10]} ticks={[1, 3, 5, 7, 9, 10]} tick={{ fontSize: 12, fill: "#4c615c" }} />
                      <Tooltip
                        labelFormatter={(label, payload) => payload?.[0]?.payload?.fullDate || label}
                        formatter={(val) => [`${val} / 10`, "Mood Score"]}
                      />
                      <Line
                        type="monotone"
                        dataKey="score"
                        stroke="#1f5f5b"
                        strokeWidth={3}
                        dot={{ r: 5, fill: "#1f5f5b" }}
                        activeDot={{ r: 7, fill: "#b86f35" }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            <h3 style={{ fontSize: "1.1rem", marginBottom: "0.75rem" }}>
              Date-Wise Mood History ({moods.length})
            </h3>
            {moods.length === 0 ? (
              <div className="card empty-state">
                <p>No mood entries recorded for this period yet.</p>
              </div>
            ) : (
              <div className="history-list">
                {moods.map((entry) => {
                  const isDeleting = deletingId === entry.id;
                  return (
                    <article key={entry.id} className="card">
                      <div className="history-card-header">
                        <div>
                          <div className="history-card-title">
                            <span className="badge badge-sage">
                              {entry.mood_score} / 10 · {MOOD_SCALE_LABELS[entry.mood_score] || ""}
                            </span>
                            <span className="history-meta" style={{ marginTop: 0 }}>
                              <Calendar size={14} aria-hidden="true" />
                              {entry.entry_date}
                            </span>
                          </div>
                          <div className="tag-row">
                            {entry.emotions.map((tag) => (
                              <span key={tag} className="badge badge-slate">
                                {EMOTION_LABEL_MAP[tag] || tag}
                              </span>
                            ))}
                          </div>
                          {entry.note && (
                            <p style={{ marginTop: "0.5rem", fontSize: "0.92rem", color: "var(--text-secondary)" }}>
                              {entry.note}
                            </p>
                          )}
                        </div>

                        <div className="history-card-actions">
                          <ConfirmDeleteButton
                            onConfirm={() => handleDelete(entry.id)}
                            loading={isDeleting}
                            itemName={`mood entry #${entry.id}`}
                          />
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
