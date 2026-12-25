import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Minus,
  ShieldCheck,
  Smile,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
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
import EmptyState from "../components/EmptyState";
import NotificationToast from "../components/NotificationToast";
import PageHeader from "../components/PageHeader";
import { SkeletonCard } from "../components/SkeletonCard";
import StatusAlert from "../components/StatusAlert";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function moodLevelClass(score) {
  if (score === null || score === undefined) return "";
  if (score <= 4) return "level-low";
  if (score <= 7) return "level-mid";
  return "level-high";
}

function buildCalendarCells(year, month, scoreMap) {
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];

  for (let i = 0; i < firstDay; i += 1) {
    cells.push({ empty: true, key: `pad-${i}` });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const score = scoreMap[iso] ?? null;
    cells.push({ empty: false, key: iso, day, score });
  }
  return cells;
}

export default function MoodPage() {
  const [range, setRange] = useState("month");
  const [moods, setMoods] = useState([]);
  const [allMoods, setAllMoods] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  const [calCursor, setCalCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const [entryDate, setEntryDate] = useState(() => getTodayIsoDate());
  const [moodScore, setMoodScore] = useState(null);
  const [emotions, setEmotions] = useState([]);
  const [note, setNote] = useState("");
  const [consent, setConsent] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const loadMoods = useCallback(async (selectedRange) => {
    setLoading(true);
    setError("");
    try {
      const [rangeData, allData] = await Promise.all([
        fetchMoodEntries(selectedRange),
        fetchMoodEntries("all"),
      ]);
      setMoods(Array.isArray(rangeData?.moods) ? rangeData.moods : []);
      setStats(rangeData?.stats || null);
      setAllMoods(Array.isArray(allData?.moods) ? allData.moods : []);
    } catch (err) {
      setError(err.message || "Could not load mood history.");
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

  const calendarScoreMap = useMemo(() => {
    const buckets = {};
    allMoods.forEach((m) => {
      if (!buckets[m.entry_date]) buckets[m.entry_date] = [];
      buckets[m.entry_date].push(m.mood_score);
    });
    const avgMap = {};
    Object.entries(buckets).forEach(([day, arr]) => {
      avgMap[day] = Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10;
    });
    return avgMap;
  }, [allMoods]);

  const calendarCells = useMemo(
    () => buildCalendarCells(calCursor.year, calCursor.month, calendarScoreMap),
    [calCursor, calendarScoreMap]
  );

  const monthLabel = new Date(calCursor.year, calCursor.month, 1).toLocaleDateString(
    undefined,
    { month: "long", year: "numeric" }
  );

  function shiftMonth(delta) {
    setCalCursor((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!moodScore) {
      setError("Please select a mood score from 1 to 10.");
      return;
    }
    if (emotions.length === 0) {
      setError("Please select at least one emotion.");
      return;
    }
    if (!consent) {
      setError("Please check the consent box to save your check-in.");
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
      setToast({ variant: "success", message: "Mood check-in saved." });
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
    try {
      await deleteMoodEntryById(id);
      setToast({ variant: "success", message: "Mood entry deleted." });
      await loadMoods(range);
    } catch (err) {
      setError(err.message || "Could not delete mood entry.");
    } finally {
      setDeletingId(null);
    }
  }

  const trend =
    stats?.trend === "improving"
      ? { label: "Improving", Icon: TrendingUp, cls: "badge-mint" }
      : stats?.trend === "declining"
      ? { label: "Trending lower", Icon: TrendingDown, cls: "badge-peach" }
      : stats?.trend === "steady"
      ? { label: "Steady", Icon: Minus, cls: "badge-lavender" }
      : { label: "Building", Icon: Minus, cls: "badge-neutral" };
  const TrendIcon = trend.Icon;

  return (
    <div className="page-stack">
      <PageHeader
        title="Mood Tracker"
        description="Record how you are feeling each day and notice patterns over time."
      />

      {error && <StatusAlert variant="error" message={error} />}

      <form className="card card-elevated form-stack" onSubmit={handleSubmit} noValidate>
        <div className="section-heading" style={{ marginBottom: 0 }}>
          <div>
            <h2>How are you feeling?</h2>
            <p>Select a score, tag your emotions, and add an optional note.</p>
          </div>
          <input
            id="mood-date"
            type="date"
            value={entryDate}
            onChange={(e) => setEntryDate(e.target.value)}
            className="text-input"
            style={{ width: "auto" }}
            aria-label="Mood entry date"
          />
        </div>

        <div className="mood-scale-grid" role="radiogroup" aria-label="Mood scale 1 to 10">
          {Array.from({ length: 10 }, (_, idx) => idx + 1).map((val) => (
            <button
              key={val}
              type="button"
              aria-pressed={moodScore === val}
              className={`mood-score-btn${moodScore === val ? " selected" : ""}`}
              onClick={() => setMoodScore(val)}
            >
              <strong>{val}</strong>
              <span>{MOOD_SCALE_LABELS[val]}</span>
            </button>
          ))}
        </div>

        <div className="field-group">
          <span className="field-label" id="mood-emotions-lbl">
            Emotions
          </span>
          <EmotionPicker
            selected={emotions}
            onChange={setEmotions}
            labelId="mood-emotions-lbl"
          />
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="mood-note">
            Note <span className="field-optional">(Optional)</span>
          </label>
          <textarea
            id="mood-note"
            rows={2}
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Anything that influenced your mood today..."
            className="textarea-input"
          />
        </div>

        <div className="consent-box">
          <label className="consent-checkbox">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>I consent to saving this mood entry to my personal history.</span>
          </label>
          <div>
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
        </div>
      </form>

      {/* Summary Metrics */}
      <div className="grid-4">
        <div className="card metric-card">
          <span className="metric-label">Average Mood</span>
          <div className="metric-value">
            {stats?.average !== null && stats?.average !== undefined ? stats.average : "—"}
            {stats?.average !== null && stats?.average !== undefined && <span> / 10</span>}
          </div>
        </div>
        <div className="card metric-card">
          <span className="metric-label">Score Range</span>
          <div className="metric-value">
            {stats?.count > 0 ? `${stats.min}–${stats.max}` : "—"}
          </div>
        </div>
        <div className="card metric-card">
          <span className="metric-label">Trend</span>
          <div>
            <span className={`badge ${trend.cls}`}>
              <TrendIcon size={13} aria-hidden="true" />
              {trend.label}
            </span>
          </div>
        </div>
        <div className="card metric-card">
          <span className="metric-label">Top Emotion</span>
          <div className="metric-value" style={{ fontSize: "1.3rem" }}>
            {stats?.top_emotions?.[0]
              ? EMOTION_LABEL_MAP[stats.top_emotions[0].emotion] || stats.top_emotions[0].emotion
              : "—"}
          </div>
        </div>
      </div>

      {/* Chart + Mood Calendar */}
      <div className="dashboard-split">
        <section className="card">
          <div className="section-heading">
            <div>
              <h2>Mood Trends</h2>
              <p>Daily average score</p>
            </div>
            <div className="tab-bar" style={{ borderBottom: "none", paddingBottom: 0 }}>
              {[
                { id: "week", label: "7D" },
                { id: "month", label: "30D" },
                { id: "all", label: "All" },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`tab-btn${range === item.id ? " active" : ""}`}
                  style={{ padding: "0.34rem 0.78rem", fontSize: "0.8rem" }}
                  onClick={() => setRange(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <SkeletonCard lines={4} showHeader={false} />
          ) : chartData.length > 0 ? (
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="moodAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8B7BE8" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#8B7BE8" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ececf4" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 12, fill: "#85899A" }} axisLine={false} tickLine={false} />
                  <YAxis domain={[1, 10]} ticks={[1, 4, 7, 10]} tick={{ fontSize: 12, fill: "#85899A" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    labelFormatter={(lbl, payload) => payload?.[0]?.payload?.fullDate || lbl}
                    formatter={(val) => [`${val} / 10`, "Mood"]}
                    contentStyle={{ borderRadius: "12px", border: "1px solid #e9eaf3" }}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke="#8B7BE8"
                    strokeWidth={3}
                    fill="url(#moodAreaGrad)"
                    dot={{ r: 4, fill: "#8B7BE8", stroke: "#fff", strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              icon={Smile}
              title="No entries in this period"
              description="Log a mood check-in above to start your trend chart."
            />
          )}
        </section>

        <section className="card">
          <div className="calendar-header">
            <h2 style={{ fontSize: "1.08rem" }}>{monthLabel}</h2>
            <div style={{ display: "flex", gap: "0.3rem" }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          <div className="calendar-grid">
            {WEEKDAYS.map((day) => (
              <div key={day} className="calendar-weekday">
                {day}
              </div>
            ))}
            {calendarCells.map((cell) =>
              cell.empty ? (
                <div key={cell.key} className="calendar-cell empty" />
              ) : (
                <div
                  key={cell.key}
                  className={`calendar-cell ${moodLevelClass(cell.score)}`}
                  title={cell.score !== null ? `${cell.key}: ${cell.score}/10` : `${cell.key}: No entry`}
                >
                  <span>{cell.day}</span>
                  {cell.score !== null && (
                    <span className="calendar-cell-score">{cell.score}</span>
                  )}
                </div>
              )
            )}
          </div>

          <div className="prob-legend" style={{ marginTop: "0.9rem", fontSize: "0.76rem" }}>
            <span><span className="prob-dot" style={{ background: "#f5d6c5" }} />1–4 Low</span>
            <span><span className="prob-dot" style={{ background: "#8B7BE8" }} />5–7 Steady</span>
            <span><span className="prob-dot" style={{ background: "#A8DCC8" }} />8–10 High</span>
          </div>
        </section>
      </div>

      {/* Mood History */}
      <section>
        <div className="section-heading">
          <h2>Mood History ({moods.length})</h2>
        </div>

        {loading ? (
          <div className="record-list">
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
          </div>
        ) : moods.length === 0 ? (
          <EmptyState
            icon={Calendar}
            title="No mood history yet"
            description="Your saved mood check-ins will appear here chronologically."
          />
        ) : (
          <div className="record-list">
            {moods.map((entry) => (
              <article key={entry.id} className="card">
                <div className="record-header">
                  <div>
                    <div className="record-title-row">
                      <span className="badge badge-lavender">
                        {entry.mood_score}/10 · {MOOD_SCALE_LABELS[entry.mood_score]}
                      </span>
                      <span className="record-meta" style={{ marginTop: 0 }}>
                        <Calendar size={13} aria-hidden="true" />
                        {entry.entry_date}
                      </span>
                    </div>
                    <div className="tag-row">
                      {entry.emotions.map((tag) => (
                        <span key={tag} className="badge badge-neutral">
                          {EMOTION_LABEL_MAP[tag] || tag}
                        </span>
                      ))}
                    </div>
                    {entry.note && (
                      <p style={{ marginTop: "0.55rem", fontSize: "0.9rem", color: "var(--text-secondary)" }}>
                        {entry.note}
                      </p>
                    )}
                  </div>
                  <ConfirmDeleteButton
                    onConfirm={() => handleDelete(entry.id)}
                    loading={deletingId === entry.id}
                    itemName={`mood entry from ${entry.entry_date}`}
                  />
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <NotificationToast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
