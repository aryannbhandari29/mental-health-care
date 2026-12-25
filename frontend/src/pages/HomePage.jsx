import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  Brain,
  ClipboardCheck,
  MessageCircleHeart,
  Smile,
  Wind,
} from "lucide-react";
import {
  BREATHING_EXERCISES,
  EMOTION_LABEL_MAP,
} from "../config/wellnessConfig";
import {
  fetchBreathingSessions,
  fetchJournalEntries,
  fetchMoodEntries,
  fetchScreenings,
  fetchWellnessSummary,
} from "../services/api";
import EmptyState from "../components/EmptyState";
import { SkeletonCard } from "../components/SkeletonCard";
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

function formatShortDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function buildRecentActivity({ moods, journal, breathing, screenings }) {
  const items = [];
  for (const m of moods) {
    items.push({
      id: `mood-${m.id}`,
      ts: m.created_at,
      title: `Mood logged: ${m.mood_score}/10`,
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
      detail: "Journal entry",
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
      title: `${s.name}: ${s.total_score}/${s.max_score}`,
      detail: s.severity,
      to: "/history",
      Icon: s.screening_type === "phq9" ? ClipboardCheck : Brain,
      tone: s.safety_flagged ? "danger" : "",
    });
  }
  return items.sort((a, b) => String(b.ts).localeCompare(String(a.ts))).slice(0, 5);
}

const QUICK_LINKS = [
  { to: "/chat", label: "AI Support", sub: "Talk through what's on your mind", Icon: MessageCircleHeart },
  { to: "/phq-9", label: "PHQ-9 Check-in", sub: "Two-week mood screening", Icon: ClipboardCheck },
  { to: "/gad-7", label: "GAD-7 Check-in", sub: "Two-week anxiety screening", Icon: Brain },
  { to: "/mood", label: "Log Mood", sub: "Track how you feel today", Icon: Smile },
  { to: "/breathing", label: "Breathing", sub: "Take a calm minute", Icon: Wind },
  { to: "/journal", label: "Journal", sub: "Write a private note", Icon: BookOpen },
];

export default function HomePage({ latestScreenings }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState(null);
  const [screenings, setScreenings] = useState([]);
  const [recentActivity, setRecentActivity] = useState([]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [sumRes, sRes, mRes, jRes, bRes] = await Promise.all([
        fetchWellnessSummary(),
        fetchScreenings({ limit: 10 }),
        fetchMoodEntries("week"),
        fetchJournalEntries({ limit: 5 }),
        fetchBreathingSessions(5),
      ]);
      const sList = Array.isArray(sRes?.screenings) ? sRes.screenings : [];
      const mList = Array.isArray(mRes?.moods) ? mRes.moods : [];
      const jList = Array.isArray(jRes?.entries) ? jRes.entries : [];
      const bList = Array.isArray(bRes?.sessions) ? bRes.sessions : [];
      setSummary(sumRes || null);
      setScreenings(sList);
      setRecentActivity(
        buildRecentActivity({ moods: mList, journal: jList, breathing: bList, screenings: sList })
      );
    } catch (err) {
      setError(err.message || "Unable to load your dashboard right now.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const weeklyMoodCount = summary?.mood?.weekly_count || 0;
  const weeklyJournalCount = summary?.journal?.weekly_count || 0;
  const weeklyBreathingCount = summary?.breathing?.weekly_count || 0;
  const avgMood = summary?.mood?.weekly_average;
  const totalCheckIns = weeklyMoodCount + weeklyJournalCount + weeklyBreathingCount;
  const weeklyGoalPct = Math.min(100, Math.round((totalCheckIns / 7) * 100));

  const latestPhq =
    screenings.find((s) => s.screening_type === "phq9") ||
    latestScreenings?.phq9?.result ||
    null;
  const latestGad =
    screenings.find((s) => s.screening_type === "gad7") ||
    latestScreenings?.gad7?.result ||
    null;

  return (
    <section className="card page-stack">
      <div className="page-header">
        <div className="page-header-copy">
          <h2>{getGreeting()}</h2>
          <p>{getTodayLabel()} — Check in gently with yourself whenever you're ready.</p>
        </div>
        <div className="page-header-actions">
          <Link to="/mood" className="btn btn-primary btn-sm">
            Daily Check-in <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </div>

      {error && <StatusAlert variant="error" message={error} />}

      {loading ? (
        <div className="stats-grid">
          <SkeletonCard lines={2} showHeader={false} />
          <SkeletonCard lines={2} showHeader={false} />
          <SkeletonCard lines={2} showHeader={false} />
          <SkeletonCard lines={2} showHeader={false} />
        </div>
      ) : (
        <div className="stats-grid">
          <Link to="/history" className="stat-card">
            <div className="stat-number">{screenings.length}</div>
            <div className="stat-label">Saved Screenings</div>
            {latestPhq || latestGad ? (
              <div className="stat-sub">
                {latestPhq ? `PHQ-9: ${latestPhq.total_score}/27` : ""}
                {latestPhq && latestGad ? " · " : ""}
                {latestGad ? `GAD-7: ${latestGad.total_score}/21` : ""}
              </div>
            ) : null}
          </Link>

          <Link to="/mood" className="stat-card">
            <div className="stat-number">
              {avgMood !== null && avgMood !== undefined ? avgMood : "--"}
              {avgMood !== null && avgMood !== undefined && <span> /10</span>}
            </div>
            <div className="stat-label">Avg Mood (7d)</div>
            <div className="stat-sub">
              {weeklyMoodCount > 0 ? `${weeklyMoodCount} check-ins` : "No logs yet"}
            </div>
          </Link>

          <Link to="/journal" className="stat-card">
            <div className="stat-number">{summary?.journal?.total_count || 0}</div>
            <div className="stat-label">Journal Entries</div>
            <div className="stat-sub">{weeklyJournalCount} this week</div>
          </Link>

          <Link to="/breathing" className="stat-card">
            <div className="stat-number">{summary?.breathing?.total_sessions || 0}</div>
            <div className="stat-label">Breathing Sessions</div>
            <div className="stat-sub">{weeklyBreathingCount} this week</div>
          </Link>
        </div>
      )}

      <div className="progress-container">
        <div className="section-heading" style={{ marginBottom: 0 }}>
          <h3>Weekly Wellness Activity</h3>
          <span className="field-helper">
            {totalCheckIns} of 7 gentle check-ins logged this week
          </span>
        </div>
        <div className="progress-bar" role="progressbar" aria-valuenow={weeklyGoalPct} aria-valuemin={0} aria-valuemax={100}>
          <div className="progress-fill" style={{ width: `${weeklyGoalPct > 0 ? Math.max(weeklyGoalPct, 8) : 0}%` }}>
            {weeklyGoalPct > 0 ? `${weeklyGoalPct}%` : ""}
          </div>
        </div>
      </div>

      <div>
        <div className="section-heading">
          <h3>Quick Actions</h3>
        </div>
        <div className="quick-links-grid">
          {QUICK_LINKS.map((item) => {
            const Icon = item.Icon;
            return (
              <Link key={item.to} to={item.to} className="quick-link-tile">
                <span className="icon-chip" aria-hidden="true">
                  <Icon size={18} />
                </span>
                <div>
                  <strong>{item.label}</strong>
                  <span>{item.sub}</span>
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      <div>
        <div className="section-heading">
          <h3>Recent Activity</h3>
          <Link to="/history" className="section-link">
            View all <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
        {recentActivity.length === 0 ? (
          <EmptyState
            icon={Smile}
            title="No saved activity yet"
            description="Records only appear here when you explicitly choose to save a screening, mood entry, journal note, or breathing session."
          />
        ) : (
          <div className="card-clean" style={{ padding: "0.4rem 1rem" }}>
            <div className="activity-list">
              {recentActivity.map((item) => {
                const Icon = item.Icon;
                return (
                  <Link key={item.id} to={item.to} className="activity-row">
                    <span className={`icon-chip${item.tone ? ` ${item.tone}` : ""}`} aria-hidden="true">
                      <Icon size={17} />
                    </span>
                    <div className="activity-row-copy">
                      <span className="activity-row-title">{item.title}</span>
                      {item.detail && <span className="activity-row-detail">{item.detail}</span>}
                    </div>
                    <span className="activity-row-time">{formatShortDate(item.ts)}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
