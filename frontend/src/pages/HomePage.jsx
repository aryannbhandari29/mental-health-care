import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  BarChart3,
  BookOpen,
  Brain,
  ClipboardCheck,
  Clock,
  Lock,
  MessageCircleHeart,
  Minus,
  RefreshCw,
  ShieldCheck,
  Smile,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wind,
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
  BREATHING_EXERCISES,
  EMOTION_LABEL_MAP,
  MOOD_SCALE_LABELS,
} from "../config/wellnessConfig";
import {
  fetchAssessments,
  fetchBreathingSessions,
  fetchJournalEntries,
  fetchMoodEntries,
  fetchScreenings,
  fetchWellnessSummary,
} from "../services/api";
import DisclaimerBanner from "../components/DisclaimerBanner";
import { SkeletonCard } from "../components/SkeletonCard";
import StatusAlert from "../components/StatusAlert";

const FEATURE_LINKS = [
  {
    to: "/mood",
    title: "Mood Tracker",
    desc: "Daily 1–10 check-ins, emotions, and weekly/monthly charts.",
    Icon: Smile,
    tone: "sage",
  },
  {
    to: "/journal",
    title: "Private Journal",
    desc: "Local reflections with search, tags, edit & delete controls.",
    Icon: BookOpen,
    tone: "warm",
  },
  {
    to: "/breathing",
    title: "Breathing Exercises",
    desc: "Guided Box (4-4-4-4), 4-7-8, and Deep breathing timers.",
    Icon: Wind,
    tone: "sage",
  },
  {
    to: "/phq-9",
    title: "PHQ-9 Screening",
    desc: "Validated 9-question depression symptom screening tool.",
    Icon: Activity,
    tone: "sage",
  },
  {
    to: "/gad-7",
    title: "GAD-7 Screening",
    desc: "Validated 7-question anxiety symptom screening tool.",
    Icon: Brain,
    tone: "warm",
  },
  {
    to: "/assessment",
    title: "Workplace Survey",
    desc: "OSMI 2014 survey estimate from our Random Forest model.",
    Icon: BarChart3,
    tone: "sage",
  },
  {
    to: "/chat",
    title: "AI Wellness Chat",
    desc: "Empathetic Gemini companion with safety-first guardrails.",
    Icon: MessageCircleHeart,
    tone: "warm",
  },
];

function getTrendBadge(trend) {
  if (trend === "improving") return { label: "Improving", Icon: TrendingUp, cls: "trend-up" };
  if (trend === "declining") return { label: "Declining", Icon: TrendingDown, cls: "trend-down" };
  if (trend === "steady") return { label: "Steady", Icon: Minus, cls: "trend-flat" };
  return { label: "Need 2+ logs", Icon: Minus, cls: "trend-flat" };
}

function formatTimestamp(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function buildRecentActivity({ moods, journal, breathing, screenings, assessments }) {
  const items = [];

  for (const m of moods) {
    items.push({
      id: `mood-${m.id}`,
      timestamp: m.created_at,
      category: "Mood",
      title: `Mood ${m.mood_score}/10 (${MOOD_SCALE_LABELS[m.mood_score] || ""})`,
      detail: m.emotions.map((t) => EMOTION_LABEL_MAP[t] || t).join(", "),
      to: "/mood",
      Icon: Smile,
      tone: "sage",
    });
  }

  for (const j of journal) {
    items.push({
      id: `journal-${j.id}`,
      timestamp: j.updated_at || j.created_at,
      category: "Journal",
      title: j.title,
      detail:
        j.emotions.length > 0
          ? j.emotions.map((t) => EMOTION_LABEL_MAP[t] || t).join(", ")
          : "Private reflection saved locally",
      to: "/journal",
      Icon: BookOpen,
      tone: "warm",
    });
  }

  for (const b of breathing) {
    const ex = BREATHING_EXERCISES[b.exercise_type];
    items.push({
      id: `breathing-${b.id}`,
      timestamp: b.created_at,
      category: "Breathing",
      title: ex ? ex.name : b.exercise_type,
      detail: `${b.cycles_completed} cycles · ${b.duration_seconds}s`,
      to: "/breathing",
      Icon: Wind,
      tone: "sage",
    });
  }

  for (const s of screenings) {
    items.push({
      id: `screening-${s.id}`,
      timestamp: s.created_at,
      category: s.name,
      title: `${s.name} score ${s.total_score}/${s.max_score}`,
      detail: s.severity,
      to: "/history",
      Icon: s.screening_type === "phq9" ? Activity : Brain,
      tone: s.safety_flagged ? "danger" : "sage",
    });
  }

  for (const a of assessments) {
    items.push({
      id: `assessment-${a.id}`,
      timestamp: a.created_at,
      category: "Survey",
      title: `Workplace survey: ${a.predicted_category}`,
      detail: `Model ${a.model_version}`,
      to: "/history",
      Icon: BarChart3,
      tone: "warm",
    });
  }

  return items
    .sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)))
    .slice(0, 8);
}

export default function HomePage({
  apiStatus,
  apiInfo,
  latestResult,
  latestScreenings,
}) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [wellness, setWellness] = useState(null);
  const [savedLatest, setSavedLatest] = useState({ phq9: null, gad7: null });
  const [recentActivity, setRecentActivity] = useState([]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [summary, moodsRes, journalRes, breathingRes, screeningsRes, assessmentsRes] =
        await Promise.all([
          fetchWellnessSummary(),
          fetchMoodEntries("week"),
          fetchJournalEntries({ limit: 5 }),
          fetchBreathingSessions(5),
          fetchScreenings({ limit: 10 }),
          fetchAssessments(5),
        ]);

      const screenings = Array.isArray(screeningsRes?.screenings)
        ? screeningsRes.screenings
        : [];
      setWellness(summary);
      setSavedLatest({
        phq9: screenings.find((r) => r.screening_type === "phq9") || null,
        gad7: screenings.find((r) => r.screening_type === "gad7") || null,
      });
      setRecentActivity(
        buildRecentActivity({
          moods: Array.isArray(moodsRes?.moods) ? moodsRes.moods.slice(0, 5) : [],
          journal: Array.isArray(journalRes?.entries) ? journalRes.entries : [],
          breathing: Array.isArray(breathingRes?.sessions) ? breathingRes.sessions : [],
          screenings,
          assessments: Array.isArray(assessmentsRes?.assessments)
            ? assessmentsRes.assessments
            : [],
        })
      );
    } catch (err) {
      setLoadError(
        err.message || "Unable to reach the backend API to load your dashboard."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const phq9Display = latestScreenings?.phq9?.result || savedLatest.phq9 || null;
  const phq9IsSaved = Boolean(
    latestScreenings?.phq9?.savedRecord || (!latestScreenings?.phq9 && savedLatest.phq9)
  );
  const gad7Display = latestScreenings?.gad7?.result || savedLatest.gad7 || null;
  const gad7IsSaved = Boolean(
    latestScreenings?.gad7?.savedRecord || (!latestScreenings?.gad7 && savedLatest.gad7)
  );

  const trendInfo = getTrendBadge(wellness?.mood_trend);
  const TrendIcon = trendInfo.Icon;

  return (
    <div className="home-page">
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">
            <Sparkles size={14} aria-hidden="true" />
            Unified Wellness Dashboard
          </span>
          <h1 className="hero-title">
            Calm, private tools for daily reflection and insight.
          </h1>
          <p className="hero-subtitle">
            Log moods, write in your private journal, practice guided breathing, take
            validated PHQ-9 and GAD-7 screenings, or chat with our AI companion —
            always with explicit opt-in consent.
          </p>
          <div className="hero-actions">
            <Link to="/mood" className="btn btn-primary btn-lg">
              Log Today&apos;s Mood
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <Link to="/chat" className="btn btn-secondary btn-lg">
              <MessageCircleHeart size={18} aria-hidden="true" />
              Open AI Chat
            </Link>
          </div>
        </div>

        <aside className="hero-panel" aria-label="Privacy and system highlights">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem" }}>
            <h2 style={{ fontSize: "1.12rem" }}>Privacy-First by Design</h2>
            <span className={`api-pill ${apiStatus}`}>
              <span className="api-pill-dot" aria-hidden="true" />
              {apiStatus === "online"
                ? `v${apiInfo?.version || "0.1.0"}`
                : apiStatus === "offline"
                ? "Offline"
                : "Checking"}
            </span>
          </div>

          <div className="privacy-feature-list">
            <div className="privacy-feature-item">
              <span className="icon-chip" aria-hidden="true">
                <Lock size={17} />
              </span>
              <div>
                <strong style={{ fontSize: "0.93rem" }}>Zero Automatic Saving</strong>
                <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                  Nothing is written to SQLite unless you explicitly consent.
                </p>
              </div>
            </div>
            <div className="privacy-feature-item">
              <span className="icon-chip warm" aria-hidden="true">
                <ShieldCheck size={17} />
              </span>
              <div>
                <strong style={{ fontSize: "0.93rem" }}>Private Local Storage</strong>
                <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                  Journal entries and screenings are never sent to Gemini.
                </p>
              </div>
            </div>
            <div className="privacy-feature-item">
              <span className="icon-chip" aria-hidden="true">
                <Trash2 size={17} />
              </span>
              <div>
                <strong style={{ fontSize: "0.93rem" }}>Full Deletion Control</strong>
                <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                  Every saved record has two-step delete confirmation.
                </p>
              </div>
            </div>
          </div>
        </aside>
      </section>

      <section className="home-section" aria-labelledby="tools-heading">
        <div className="section-header" style={{ marginBottom: "1rem" }}>
          <h2 id="tools-heading" style={{ fontSize: "1.45rem" }}>Explore All Tools</h2>
          <p>Quick navigation to every wellness, screening, and assessment feature.</p>
        </div>

        <div className="feature-hub-grid">
          {FEATURE_LINKS.map((item) => {
            const Icon = item.Icon;
            return (
              <Link key={item.to} to={item.to} className="card feature-hub-card">
                <span className={`icon-chip${item.tone === "warm" ? " warm" : ""}`} aria-hidden="true">
                  <Icon size={19} />
                </span>
                <div className="feature-hub-copy">
                  <h3>{item.title}</h3>
                  <p>{item.desc}</p>
                </div>
                <ArrowRight size={16} className="feature-hub-arrow" aria-hidden="true" />
              </Link>
            );
          })}
        </div>
      </section>

      <section className="home-section" aria-labelledby="overview-heading">
        <div className="history-toolbar" style={{ marginBottom: "1rem" }}>
          <div className="section-header" style={{ marginBottom: 0 }}>
            <h2 id="overview-heading" style={{ fontSize: "1.45rem" }}>
              Wellness Overview (Last 7 Days)
            </h2>
            <p>Live summary computed directly from your saved local records.</p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={loadDashboard}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? "spinner" : ""} aria-hidden="true" />
            Refresh
          </button>
        </div>

        {loadError && (
          <div style={{ marginBottom: "1rem" }}>
            <StatusAlert variant="error" title="Could not load live summary" message={loadError}>
              <div style={{ marginTop: "0.45rem" }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={loadDashboard}>
                  Try Again
                </button>
              </div>
            </StatusAlert>
          </div>
        )}

        {loading ? (
          <div className="stats-strip-4">
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
          </div>
        ) : (
          <div className="stats-strip-4">
            <div className="card dashboard-card">
              <div className="dashboard-card-top">
                <span className="icon-chip" aria-hidden="true">
                  <Smile size={18} />
                </span>
                <span className={`badge badge-slate ${trendInfo.cls}`}>
                  <TrendIcon size={13} aria-hidden="true" />
                  {trendInfo.label}
                </span>
              </div>
              <h3>Latest Mood</h3>
              {wellness?.latest_mood ? (
                <>
                  <div className="dashboard-score">
                    {wellness.latest_mood.mood_score}
                    <span> / 10</span>
                  </div>
                  <p className="dashboard-status">
                    {MOOD_SCALE_LABELS[wellness.latest_mood.mood_score]} ·{" "}
                    {wellness.latest_mood.entry_date}
                  </p>
                </>
              ) : (
                <p className="dashboard-empty">No mood logged yet.</p>
              )}
            </div>

            <div className="card dashboard-card">
              <div className="dashboard-card-top">
                <span className="icon-chip warm" aria-hidden="true">
                  <BookOpen size={18} />
                </span>
                <span className="badge badge-slate">Local Only</span>
              </div>
              <h3>Journal Activity</h3>
              <div className="dashboard-score">
                {wellness ? wellness.journal_this_week : 0}
                <span> this week</span>
              </div>
              <p className="dashboard-status">
                {wellness ? `${wellness.journal_total} total entries` : "0 total entries"}
              </p>
            </div>

            <div className="card dashboard-card">
              <div className="dashboard-card-top">
                <span className="icon-chip" aria-hidden="true">
                  <Wind size={18} />
                </span>
                <span className="badge badge-sage">Guided</span>
              </div>
              <h3>Breathing Sessions</h3>
              <div className="dashboard-score">
                {wellness ? wellness.breathing_sessions_this_week : 0}
                <span> this week</span>
              </div>
              <p className="dashboard-status">
                {wellness ? `${wellness.breathing_minutes_this_week} min practiced` : "0 min practiced"}
              </p>
            </div>

            <div className="card dashboard-card">
              <div className="dashboard-card-top">
                <span className="icon-chip warm" aria-hidden="true">
                  <TrendingUp size={18} />
                </span>
                <span className="badge badge-slate">7-Day Avg</span>
              </div>
              <h3>Weekly Mood Avg</h3>
              <div className="dashboard-score">
                {wellness?.weekly_mood_average !== null &&
                wellness?.weekly_mood_average !== undefined
                  ? wellness.weekly_mood_average
                  : "—"}
                {wellness?.weekly_mood_average !== null &&
                  wellness?.weekly_mood_average !== undefined && <span> / 10</span>}
              </div>
              <p className="dashboard-status">
                {wellness?.top_emotions_week?.[0]
                  ? `Top: ${
                      EMOTION_LABEL_MAP[wellness.top_emotions_week[0].emotion] ||
                      wellness.top_emotions_week[0].emotion
                    }`
                  : `${wellness?.weekly_mood_count || 0} logs this week`}
              </p>
            </div>
          </div>
        )}

        {!loading && wellness?.mood_series_7d?.length > 0 && (
          <div className="card chart-card" style={{ marginTop: "1.1rem" }}>
            <h3>7-Day Mood Trend</h3>
            <div style={{ width: "100%", height: "210px" }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={wellness.mood_series_7d} margin={{ top: 10, right: 20, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e4ece7" />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(val) => val.slice(5)}
                    tick={{ fontSize: 12, fill: "#4c615c" }}
                  />
                  <YAxis domain={[1, 10]} ticks={[1, 4, 7, 10]} tick={{ fontSize: 12, fill: "#4c615c" }} />
                  <Tooltip formatter={(val) => [`${val} / 10`, "Daily Avg"]} />
                  <Line
                    type="monotone"
                    dataKey="average"
                    stroke="#1f5f5b"
                    strokeWidth={3}
                    dot={{ r: 4, fill: "#1f5f5b" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </section>

      <section className="home-section" aria-labelledby="screenings-heading">
        <div className="section-header" style={{ marginBottom: "1rem" }}>
          <h2 id="screenings-heading" style={{ fontSize: "1.45rem" }}>
            Latest Screenings &amp; Survey
          </h2>
          <p>Informational screening scores and ML estimates — never clinical diagnoses.</p>
        </div>

        <div className="grid-3">
          <div className="card dashboard-card">
            <div className="dashboard-card-top">
              <span className="icon-chip" aria-hidden="true">
                <Activity size={18} />
              </span>
              {phq9Display && (
                <span className={`badge ${phq9IsSaved ? "badge-sage" : "badge-warm"}`}>
                  {phq9IsSaved ? "Saved" : "Session only"}
                </span>
              )}
            </div>
            <h3>PHQ-9 Screening</h3>
            {phq9Display ? (
              <>
                <div className="dashboard-score">
                  {phq9Display.total_score}
                  <span> / {phq9Display.max_score}</span>
                </div>
                <p className="dashboard-status">
                  {phq9Display.severity}
                  {phq9Display.safety_flagged ? " · Safety support noted" : ""}
                </p>
              </>
            ) : (
              <p className="dashboard-empty">No PHQ-9 screening recorded yet.</p>
            )}
            <Link to="/phq-9" className="btn btn-secondary btn-sm" style={{ marginTop: "auto", width: "fit-content" }}>
              {phq9Display ? "Retake PHQ-9" : "Start PHQ-9"}
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>

          <div className="card dashboard-card">
            <div className="dashboard-card-top">
              <span className="icon-chip warm" aria-hidden="true">
                <Brain size={18} />
              </span>
              {gad7Display && (
                <span className={`badge ${gad7IsSaved ? "badge-sage" : "badge-warm"}`}>
                  {gad7IsSaved ? "Saved" : "Session only"}
                </span>
              )}
            </div>
            <h3>GAD-7 Screening</h3>
            {gad7Display ? (
              <>
                <div className="dashboard-score">
                  {gad7Display.total_score}
                  <span> / {gad7Display.max_score}</span>
                </div>
                <p className="dashboard-status">{gad7Display.severity}</p>
              </>
            ) : (
              <p className="dashboard-empty">No GAD-7 screening recorded yet.</p>
            )}
            <Link to="/gad-7" className="btn btn-secondary btn-sm" style={{ marginTop: "auto", width: "fit-content" }}>
              {gad7Display ? "Retake GAD-7" : "Start GAD-7"}
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>

          <div className="card dashboard-card">
            <div className="dashboard-card-top">
              <span className="icon-chip" aria-hidden="true">
                <BarChart3 size={18} />
              </span>
              {latestResult?.prediction && (
                <span className={`badge ${latestResult.savedRecord ? "badge-sage" : "badge-warm"}`}>
                  {latestResult.savedRecord ? "Saved" : "Session only"}
                </span>
              )}
            </div>
            <h3>Workplace Survey (ML)</h3>
            {latestResult?.prediction ? (
              <>
                <div className="dashboard-score" style={{ fontSize: "1.4rem" }}>
                  Estimate: {latestResult.prediction.predicted_category}
                </div>
                <p className="dashboard-status">
                  Model: {latestResult.prediction.model_version}
                </p>
              </>
            ) : (
              <p className="dashboard-empty">
                Complete the 22-question survey for an informational ML estimate.
              </p>
            )}
            <Link
              to={latestResult?.prediction ? "/results" : "/assessment"}
              className="btn btn-secondary btn-sm"
              style={{ marginTop: "auto", width: "fit-content" }}
            >
              {latestResult?.prediction ? "View Results" : "Start Survey"}
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section className="home-section" aria-labelledby="recent-heading">
        <div className="section-header" style={{ marginBottom: "1rem" }}>
          <h2 id="recent-heading" style={{ fontSize: "1.45rem" }}>Recent Activity</h2>
          <p>Your latest saved moods, journal entries, breathing sessions, and check-ins.</p>
        </div>

        {loading ? (
          <div className="card">
            <SkeletonCard lines={4} showHeader={false} />
          </div>
        ) : recentActivity.length === 0 ? (
          <div className="card empty-state">
            <span className="icon-chip" aria-hidden="true" style={{ width: 50, height: 50 }}>
              <ClipboardCheck size={24} />
            </span>
            <h3 style={{ fontSize: "1.2rem" }}>No saved activity yet</h3>
            <p>
              Start with a mood check-in, breathing session, or screening. Records
              appear here only after you explicitly consent to save them.
            </p>
          </div>
        ) : (
          <div className="card activity-feed">
            {recentActivity.map((item) => {
              const Icon = item.Icon;
              return (
                <Link key={item.id} to={item.to} className="activity-item">
                  <span
                    className={`icon-chip${
                      item.tone === "warm"
                        ? " warm"
                        : item.tone === "danger"
                        ? " danger"
                        : ""
                    }`}
                    aria-hidden="true"
                  >
                    <Icon size={17} />
                  </span>
                  <div className="activity-copy">
                    <div className="activity-title-row">
                      <strong>{item.title}</strong>
                      <span className="badge badge-slate">{item.category}</span>
                    </div>
                    {item.detail && <span className="activity-detail">{item.detail}</span>}
                  </div>
                  <span className="activity-time">
                    <Clock size={13} aria-hidden="true" />
                    {formatTimestamp(item.timestamp)}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section className="home-section">
        <DisclaimerBanner />
      </section>
    </div>
  );
}
