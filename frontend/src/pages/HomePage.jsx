import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  Brain,
  ClipboardCheck,
  MessageCircleHeart,
  Minus,
  RefreshCw,
  Smile,
  Sparkles,
  Sun,
  TrendingDown,
  TrendingUp,
  Wind,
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
  BREATHING_EXERCISES,
  EMOTION_LABEL_MAP,
  MOOD_SCALE_LABELS,
} from "../config/wellnessConfig";
import {
  fetchBreathingSessions,
  fetchJournalEntries,
  fetchMoodEntries,
  fetchScreenings,
  fetchWellnessSummary,
} from "../services/api";
import { SkeletonCard } from "../components/SkeletonCard";
import EmptyState from "../components/EmptyState";
import StatusAlert from "../components/StatusAlert";

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function getTodayLabel() {
  return new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function formatTimeAgo(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function getTrendInfo(trend) {
  if (trend === "improving") return { label: "Improving", Icon: TrendingUp, cls: "badge-mint" };
  if (trend === "declining") return { label: "Trending lower", Icon: TrendingDown, cls: "badge-peach" };
  if (trend === "steady") return { label: "Steady", Icon: Minus, cls: "badge-lavender" };
  return { label: "Building trend", Icon: Minus, cls: "badge-neutral" };
}

function buildRecentActivity({ moods, journal, breathing, screenings }) {
  const items = [];
  for (const m of moods) {
    items.push({
      id: `mood-${m.id}`,
      ts: m.created_at,
      title: `Logged mood: ${m.mood_score}/10`,
      detail: m.emotions.map((e) => EMOTION_LABEL_MAP[e] || e).join(", "),
      to: "/mood",
      Icon: Smile,
      tone: "",
    });
  }
  for (const j of journal) {
    items.push({
      id: `journal-${j.id}`,
      ts: j.updated_at || j.created_at,
      title: j.title,
      detail: "Journal reflection",
      to: "/journal",
      Icon: BookOpen,
      tone: "peach",
    });
  }
  for (const b of breathing) {
    const ex = BREATHING_EXERCISES[b.exercise_type];
    items.push({
      id: `breathing-${b.id}`,
      ts: b.created_at,
      title: ex ? ex.name : "Breathing session",
      detail: `${b.cycles_completed} cycles · ${b.duration_seconds}s`,
      to: "/breathing",
      Icon: Wind,
      tone: "mint",
    });
  }
  for (const s of screenings) {
    items.push({
      id: `screening-${s.id}`,
      ts: s.created_at,
      title: `${s.name} check-in: ${s.total_score}/${s.max_score}`,
      detail: s.severity,
      to: "/history",
      Icon: s.screening_type === "phq9" ? ClipboardCheck : Brain,
      tone: s.safety_flagged ? "danger" : "",
    });
  }
  return items.sort((a, b) => String(b.ts).localeCompare(String(a.ts))).slice(0, 5);
}

const WELLNESS_SUGGESTIONS = [
  {
    title: "Take a 2-minute breathing pause",
    text: "Try a few gentle rounds of Box Breathing between tasks to reset your focus.",
    to: "/breathing",
    Icon: Wind,
    tone: "mint",
  },
  {
    title: "Reflect on one moment today",
    text: "A short journal note helps organize thoughts and release everyday stress.",
    to: "/journal",
    Icon: BookOpen,
    tone: "peach",
  },
  {
    title: "Check in with AI Support",
    text: "Talk through what is on your mind or ask for a gentle grounding exercise.",
    to: "/chat",
    Icon: MessageCircleHeart,
    tone: "",
  },
];

export default function HomePage({ latestScreenings }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState(null);
  const [recentScreenings, setRecentScreenings] = useState({ phq9: null, gad7: null });
  const [activity, setActivity] = useState([]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [sumRes, moodRes, journalRes, breathRes, screenRes] = await Promise.all([
        fetchWellnessSummary(),
        fetchMoodEntries("week"),
        fetchJournalEntries({ limit: 5 }),
        fetchBreathingSessions(5),
        fetchScreenings({ limit: 10 }),
      ]);

      const screenings = Array.isArray(screenRes?.screenings) ? screenRes.screenings : [];
      setSummary(sumRes);
      setRecentScreenings({
        phq9: screenings.find((r) => r.screening_type === "phq9") || null,
        gad7: screenings.find((r) => r.screening_type === "gad7") || null,
      });
      setActivity(
        buildRecentActivity({
          moods: Array.isArray(moodRes?.moods) ? moodRes.moods.slice(0, 5) : [],
          journal: Array.isArray(journalRes?.entries) ? journalRes.entries : [],
          breathing: Array.isArray(breathRes?.sessions) ? breathRes.sessions : [],
          screenings,
        })
      );
    } catch (err) {
      setError(err.message || "We could not refresh your wellness overview right now.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const phq9 = latestScreenings?.phq9?.result || recentScreenings.phq9;
  const gad7 = latestScreenings?.gad7?.result || recentScreenings.gad7;
  const trend = getTrendInfo(summary?.mood_trend);
  const TrendIcon = trend.Icon;
  const activityTotal =
    (summary?.weekly_mood_count || 0) +
    (summary?.journal_this_week || 0) +
    (summary?.breathing_sessions_this_week || 0);

  return (
    <div className="page-stack">
      {/* Welcome Banner */}
      <section className="welcome-banner">
        <div className="welcome-copy">
          <span className="welcome-date">{getTodayLabel()}</span>
          <h1>{getGreeting()}, welcome back</h1>
          <p>
            Take a gentle moment to notice how you are feeling today. Small,
            consistent check-ins help build lasting emotional clarity.
          </p>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.65rem" }}>
          <Link to="/mood" className="btn btn-primary btn-lg">
            <Sun size={18} aria-hidden="true" />
            Daily Check-In
          </Link>
          <Link to="/chat" className="btn btn-secondary btn-lg">
            <MessageCircleHeart size={18} aria-hidden="true" />
            AI Support
          </Link>
        </div>
      </section>

      {error && (
        <StatusAlert variant="error" title="Could not load dashboard data" message={error}>
          <div style={{ marginTop: "0.4rem" }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={loadDashboard}>
              <RefreshCw size={14} aria-hidden="true" />
              Try Again
            </button>
          </div>
        </StatusAlert>
      )}

      {/* Wellness Overview Cards */}
      <section aria-labelledby="overview-title">
        <div className="section-heading">
          <div>
            <h2 id="overview-title">Wellness Overview</h2>
            <p>Your latest saved check-ins and weekly rhythm</p>
          </div>
          <Link to="/reports" className="section-link">
            View Reports <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>

        {loading ? (
          <div className="grid-4">
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
          </div>
        ) : (
          <div className="grid-4">
            <Link to="/mood" className="card metric-card card-lavender">
              <div className="metric-card-top">
                <span className="icon-chip" aria-hidden="true">
                  <Smile size={19} />
                </span>
                <span className={`badge ${trend.cls}`}>
                  <TrendIcon size={12} aria-hidden="true" />
                  {trend.label}
                </span>
              </div>
              <span className="metric-label">Current Mood</span>
              {summary?.latest_mood ? (
                <>
                  <div className="metric-value">
                    {summary.latest_mood.mood_score}
                    <span> / 10</span>
                  </div>
                  <span className="metric-sub">
                    {MOOD_SCALE_LABELS[summary.latest_mood.mood_score]} · {summary.latest_mood.entry_date}
                  </span>
                </>
              ) : (
                <>
                  <div className="metric-value">—</div>
                  <span className="metric-sub">Log your first mood today</span>
                </>
              )}
            </Link>

            <Link to="/phq-9" className="card metric-card">
              <div className="metric-card-top">
                <span className="icon-chip mint" aria-hidden="true">
                  <ClipboardCheck size={19} />
                </span>
                {phq9 && <span className="badge badge-neutral">PHQ-9</span>}
              </div>
              <span className="metric-label">Recent PHQ-9</span>
              {phq9 ? (
                <>
                  <div className="metric-value">
                    {phq9.total_score}
                    <span> / {phq9.max_score}</span>
                  </div>
                  <span className="metric-sub">{phq9.severity}</span>
                </>
              ) : (
                <>
                  <div className="metric-value">—</div>
                  <span className="metric-sub">No screening completed yet</span>
                </>
              )}
            </Link>

            <Link to="/gad-7" className="card metric-card">
              <div className="metric-card-top">
                <span className="icon-chip peach" aria-hidden="true">
                  <Brain size={19} />
                </span>
                {gad7 && <span className="badge badge-neutral">GAD-7</span>}
              </div>
              <span className="metric-label">Recent GAD-7</span>
              {gad7 ? (
                <>
                  <div className="metric-value">
                    {gad7.total_score}
                    <span> / {gad7.max_score}</span>
                  </div>
                  <span className="metric-sub">{gad7.severity}</span>
                </>
              ) : (
                <>
                  <div className="metric-value">—</div>
                  <span className="metric-sub">No screening completed yet</span>
                </>
              )}
            </Link>

            <Link to="/reports" className="card metric-card card-mint">
              <div className="metric-card-top">
                <span className="icon-chip mint" aria-hidden="true">
                  <Sparkles size={19} />
                </span>
                <span className="badge badge-mint">Last 7 days</span>
              </div>
              <span className="metric-label">Wellness Activities</span>
              <div className="metric-value">
                {activityTotal}
                <span> logged</span>
              </div>
              <span className="metric-sub">
                {summary?.breathing_minutes_this_week || 0} min breathing · {summary?.journal_this_week || 0} journal notes
              </span>
            </Link>
          </div>
        )}
      </section>

      {/* Quick Actions */}
      <section aria-labelledby="actions-title">
        <div className="section-heading">
          <div>
            <h2 id="actions-title">Quick Actions</h2>
            <p>Jump straight into the support you need right now</p>
          </div>
        </div>

        <div className="quick-actions-grid">
          <Link to="/chat" className="quick-action-tile">
            <span className="icon-chip" aria-hidden="true">
              <MessageCircleHeart size={19} />
            </span>
            <strong>Talk to AI Support</strong>
            <span>Calm, supportive guidance</span>
          </Link>
          <Link to="/phq-9" className="quick-action-tile">
            <span className="icon-chip mint" aria-hidden="true">
              <ClipboardCheck size={19} />
            </span>
            <strong>Complete an Assessment</strong>
            <span>PHQ-9 or GAD-7 check-in</span>
          </Link>
          <Link to="/mood" className="quick-action-tile">
            <span className="icon-chip peach" aria-hidden="true">
              <Smile size={19} />
            </span>
            <strong>Record Today&apos;s Mood</strong>
            <span>1–10 scale &amp; emotions</span>
          </Link>
          <Link to="/breathing" className="quick-action-tile">
            <span className="icon-chip mint" aria-hidden="true">
              <Wind size={19} />
            </span>
            <strong>Breathing Exercise</strong>
            <span>Guided calm timer</span>
          </Link>
          <Link to="/journal" className="quick-action-tile">
            <span className="icon-chip" aria-hidden="true">
              <BookOpen size={19} />
            </span>
            <strong>Write a Journal Entry</strong>
            <span>Private daily reflection</span>
          </Link>
        </div>
      </section>

      {/* Mood Chart + Suggestions Split */}
      <div className="dashboard-split">
        <section className="card">
          <div className="section-heading">
            <div>
              <h2>Weekly Mood Trend</h2>
              <p>
                {summary?.weekly_mood_average !== null &&
                summary?.weekly_mood_average !== undefined
                  ? `7-day average: ${summary.weekly_mood_average} / 10`
                  : "Track moods across the week to see your trend line"}
              </p>
            </div>
            <Link to="/mood" className="section-link">
              Mood Tracker <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>

          {loading ? (
            <SkeletonCard lines={4} showHeader={false} />
          ) : summary?.mood_series_7d?.length > 0 ? (
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={summary.mood_series_7d}
                  margin={{ top: 10, right: 16, left: -10, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="lavenderFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8B7BE8" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#8B7BE8" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ececf4" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(v) => v.slice(5)}
                    tick={{ fontSize: 12, fill: "#85899A" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[1, 10]}
                    ticks={[1, 4, 7, 10]}
                    tick={{ fontSize: 12, fill: "#85899A" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value) => [`${value} / 10`, "Average Mood"]}
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid #e9eaf3",
                      boxShadow: "0 10px 28px rgba(39,48,68,0.08)",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="average"
                    stroke="#8B7BE8"
                    strokeWidth={3}
                    fill="url(#lavenderFill)"
                    dot={{ r: 4, fill: "#8B7BE8", strokeWidth: 2, stroke: "#fff" }}
                    activeDot={{ r: 6, fill: "#7664DB" }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              icon={Smile}
              title="No mood entries this week"
              description="Log a quick mood check-in to start visualizing your weekly emotional trend."
              actions={
                <Link to="/mood" className="btn btn-primary btn-sm">
                  Log Mood
                </Link>
              }
            />
          )}
        </section>

        <section className="card">
          <div className="section-heading">
            <div>
              <h2>Wellness Suggestions</h2>
              <p>Simple practices to support today</p>
            </div>
          </div>

          <div className="suggestion-list">
            {WELLNESS_SUGGESTIONS.map((item) => {
              const Icon = item.Icon;
              return (
                <Link key={item.title} to={item.to} className="suggestion-item">
                  <span className={`icon-chip${item.tone ? ` ${item.tone}` : ""}`} aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  <div>
                    <strong>{item.title}</strong>
                    <p>{item.text}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </div>

      {/* Recent Activity */}
      <section className="card">
        <div className="section-heading">
          <div>
            <h2>Recent Activity</h2>
            <p>Your latest saved check-ins, reflections, and assessments</p>
          </div>
          <Link to="/history" className="section-link">
            History &amp; Progress <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>

        {loading ? (
          <SkeletonCard lines={3} showHeader={false} />
        ) : activity.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title="Your timeline is ready"
            description="Complete a mood check-in, breathing exercise, journal note, or assessment to see your progress here."
          />
        ) : (
          <div className="activity-list">
            {activity.map((item) => {
              const Icon = item.Icon;
              return (
                <Link key={item.id} to={item.to} className="activity-row">
                  <span className={`icon-chip${item.tone ? ` ${item.tone}` : ""}`} aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  <div className="activity-row-copy">
                    <span className="activity-row-title">{item.title}</span>
                    {item.detail && <span className="activity-row-detail">{item.detail}</span>}
                  </div>
                  <span className="activity-row-time">{formatTimeAgo(item.ts)}</span>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
