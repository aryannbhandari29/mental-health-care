import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BarChart2, BookOpen, Brain, ClipboardCheck, RefreshCw, Smile, Wind } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { EMOTION_LABEL_MAP } from "../config/wellnessConfig";
import {
  fetchBreathingSessions,
  fetchJournalEntries,
  fetchMoodEntries,
  fetchScreenings,
} from "../services/api";
import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { SkeletonCard } from "../components/SkeletonCard";
import StatusAlert from "../components/StatusAlert";

export default function ReportsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [moods, setMoods] = useState([]);
  const [moodStats, setMoodStats] = useState(null);
  const [screenings, setScreenings] = useState([]);
  const [journal, setJournal] = useState([]);
  const [breathing, setBreathing] = useState([]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [mRes, sRes, jRes, bRes] = await Promise.all([
        fetchMoodEntries("month"),
        fetchScreenings(),
        fetchJournalEntries(),
        fetchBreathingSessions(),
      ]);
      setMoods(Array.isArray(mRes?.moods) ? mRes.moods : []);
      setMoodStats(mRes?.stats || null);
      setScreenings(Array.isArray(sRes?.screenings) ? sRes.screenings : []);
      setJournal(Array.isArray(jRes?.entries) ? jRes.entries : []);
      setBreathing(Array.isArray(bRes?.sessions) ? bRes.sessions : []);
    } catch (err) {
      setError(err.message || "Could not load wellness reports.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const moodChart = useMemo(() => {
    const byDate = {};
    moods.forEach((m) => {
      if (!byDate[m.entry_date]) byDate[m.entry_date] = [];
      byDate[m.entry_date].push(m.mood_score);
    });
    return Object.entries(byDate)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([d, arr]) => ({
        date: d.slice(5),
        average: Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2)),
      }));
  }, [moods]);

  const screeningTrend = useMemo(() => {
    return [...screenings]
      .reverse()
      .map((s) => ({
        date: String(s.created_at).slice(5, 10),
        PHQ9: s.screening_type === "phq9" ? s.total_score : null,
        GAD7: s.screening_type === "gad7" ? s.total_score : null,
      }));
  }, [screenings]);

  const activityCounts = useMemo(
    () => [
      { name: "Mood Logs", count: moods.length, color: "#8B7BE8" },
      { name: "Journal", count: journal.length, color: "#F5D6C5" },
      { name: "Breathing", count: breathing.length, color: "#A8DCC8" },
      { name: "Assessments", count: screenings.length, color: "#7664DB" },
    ],
    [moods.length, journal.length, breathing.length, screenings.length]
  );

  const phq9List = screenings.filter((s) => s.screening_type === "phq9");
  const gad7List = screenings.filter((s) => s.screening_type === "gad7");
  const totalMinutes = Math.round(
    breathing.reduce((sum, s) => sum + (s.duration_seconds || 0), 0) / 60
  );

  return (
    <div className="page-stack">
      <PageHeader
        title="Reports"
        description="A calm summary of your recorded wellness activity, mood patterns, and screening comparisons."
        actions={
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadReports} disabled={loading}>
            <RefreshCw size={14} className={loading ? "spinner" : ""} aria-hidden="true" />
            Refresh
          </button>
        }
      />

      {error && <StatusAlert variant="error" message={error} />}

      {loading ? (
        <div className="grid-4">
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </div>
      ) : (
        <>
          <div className="grid-4">
            <div className="card metric-card card-lavender">
              <span className="icon-chip" aria-hidden="true"><Smile size={18} /></span>
              <span className="metric-label">30-Day Mood Avg</span>
              <div className="metric-value">
                {moodStats?.average !== null && moodStats?.average !== undefined ? moodStats.average : "—"}
                {moodStats?.average !== null && moodStats?.average !== undefined && <span> / 10</span>}
              </div>
              <span className="metric-sub">{moods.length} logs in 30 days</span>
            </div>
            <div className="card metric-card card-mint">
              <span className="icon-chip mint" aria-hidden="true"><Wind size={18} /></span>
              <span className="metric-label">Breathing Practice</span>
              <div className="metric-value">
                {totalMinutes}
                <span> min</span>
              </div>
              <span className="metric-sub">{breathing.length} completed sessions</span>
            </div>
            <div className="card metric-card card-peach">
              <span className="icon-chip peach" aria-hidden="true"><BookOpen size={18} /></span>
              <span className="metric-label">Journal Reflections</span>
              <div className="metric-value">{journal.length}</div>
              <span className="metric-sub">Saved entries</span>
            </div>
            <div className="card metric-card">
              <span className="icon-chip" aria-hidden="true"><ClipboardCheck size={18} /></span>
              <span className="metric-label">Saved Assessments</span>
              <div className="metric-value">{screenings.length}</div>
              <span className="metric-sub">
                {phq9List.length} PHQ-9 · {gad7List.length} GAD-7
              </span>
            </div>
          </div>

          <div className="grid-2">
            <section className="card">
              <div className="section-heading">
                <div>
                  <h2>30-Day Mood Trend</h2>
                  <p>Average mood score by day</p>
                </div>
              </div>
              {moodChart.length > 0 ? (
                <div className="chart-box">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={moodChart} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                      <defs>
                        <linearGradient id="reportMoodGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#8B7BE8" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#8B7BE8" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#ececf4" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 12, fill: "#85899A" }} axisLine={false} tickLine={false} />
                      <YAxis domain={[1, 10]} ticks={[1, 4, 7, 10]} tick={{ fontSize: 12, fill: "#85899A" }} axisLine={false} tickLine={false} />
                      <Tooltip formatter={(val) => [`${val} / 10`, "Mood"]} contentStyle={{ borderRadius: "12px", border: "1px solid #e9eaf3" }} />
                      <Area type="monotone" dataKey="average" stroke="#8B7BE8" strokeWidth={3} fill="url(#reportMoodGrad)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState
                  icon={Smile}
                  title="No mood data yet"
                  description="Log moods to generate your 30-day trend chart."
                  actions={<Link to="/mood" className="btn btn-primary btn-sm">Log Mood</Link>}
                />
              )}
            </section>

            <section className="card">
              <div className="section-heading">
                <div>
                  <h2>Wellness Activity Breakdown</h2>
                  <p>Total saved records by category</p>
                </div>
              </div>
              {moods.length + journal.length + breathing.length + screenings.length > 0 ? (
                <div className="chart-box">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={activityCounts} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#ececf4" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#586075" }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#85899A" }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ borderRadius: "12px", border: "1px solid #e9eaf3" }} />
                      <Bar dataKey="count" radius={[10, 10, 0, 0]} maxBarSize={54}>
                        {activityCounts.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState
                  icon={BarChart2}
                  title="No activity recorded yet"
                  description="Your saved wellness actions will be summarized here."
                />
              )}
            </section>
          </div>

          <section className="card">
            <div className="section-heading">
              <div>
                <h2>Assessment Score History</h2>
                <p>Compare saved PHQ-9 (0–27) and GAD-7 (0–21) scores over time</p>
              </div>
            </div>
            {screeningTrend.length > 0 ? (
              <div className="chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={screeningTrend} margin={{ top: 10, right: 18, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ececf4" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 12, fill: "#85899A" }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 27]} tick={{ fontSize: 12, fill: "#85899A" }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: "12px", border: "1px solid #e9eaf3" }} />
                    <Legend />
                    <Line type="monotone" dataKey="PHQ9" name="PHQ-9" stroke="#8B7BE8" strokeWidth={3} connectNulls dot={{ r: 5 }} />
                    <Line type="monotone" dataKey="GAD7" name="GAD-7" stroke="#3D9A7A" strokeWidth={3} connectNulls dot={{ r: 5 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                icon={Brain}
                title="No saved assessment comparisons yet"
                description="Save PHQ-9 or GAD-7 assessments to track score changes over time."
                actions={
                  <>
                    <Link to="/phq-9" className="btn btn-primary btn-sm">PHQ-9</Link>
                    <Link to="/gad-7" className="btn btn-secondary btn-sm">GAD-7</Link>
                  </>
                }
              />
            )}
          </section>

          {moodStats?.top_emotions?.length > 0 && (
            <section className="card">
              <div className="section-heading">
                <div>
                  <h2>Most Frequently Logged Emotions (30 Days)</h2>
                </div>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.55rem" }}>
                {moodStats.top_emotions.map((item) => (
                  <span key={item.emotion} className="badge badge-lavender" style={{ fontSize: "0.86rem", padding: "0.38rem 0.9rem" }}>
                    {EMOTION_LABEL_MAP[item.emotion] || item.emotion} · {item.count}
                  </span>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
