import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BarChart2, Brain, RefreshCw, Smile } from "lucide-react";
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

  const screeningTrend = useMemo(
    () =>
      [...screenings].reverse().map((s) => ({
        date: String(s.created_at).slice(5, 10),
        PHQ9: s.screening_type === "phq9" ? s.total_score : null,
        GAD7: s.screening_type === "gad7" ? s.total_score : null,
      })),
    [screenings]
  );

  const activityCounts = useMemo(
    () => [
      { name: "Mood Logs", count: moods.length, color: "#6C63FF" },
      { name: "Journal", count: journal.length, color: "#764ba2" },
      { name: "Breathing", count: breathing.length, color: "#4ECDC4" },
      { name: "Assessments", count: screenings.length, color: "#51cf66" },
    ],
    [moods.length, journal.length, breathing.length, screenings.length]
  );

  const phq9Count = screenings.filter((s) => s.screening_type === "phq9").length;
  const gad7Count = screenings.filter((s) => s.screening_type === "gad7").length;
  const totalMinutes = Math.round(breathing.reduce((sum, s) => sum + (s.duration_seconds || 0), 0) / 60);

  return (
    <section className="card page-stack">
      <PageHeader
        title="Wellness Reports"
        description="Summaries and charts generated strictly from the records you chose to save."
        actions={
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadReports} disabled={loading}>
            <RefreshCw size={14} className={loading ? "spinner" : ""} aria-hidden="true" />
            Refresh
          </button>
        }
      />

      {error && <StatusAlert variant="error" message={error} />}

      {loading ? (
        <div className="stats-grid">
          <SkeletonCard lines={2} showHeader={false} />
          <SkeletonCard lines={2} showHeader={false} />
          <SkeletonCard lines={2} showHeader={false} />
          <SkeletonCard lines={2} showHeader={false} />
        </div>
      ) : (
        <>
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-number">
                {moodStats?.average !== null && moodStats?.average !== undefined ? moodStats.average : "--"}
                {moodStats?.average !== null && moodStats?.average !== undefined && <span> /10</span>}
              </div>
              <div className="stat-label">30-Day Mood Avg</div>
              <div className="stat-sub">{moods.length} logs</div>
            </div>
            <div className="stat-card">
              <div className="stat-number">{totalMinutes}<span> min</span></div>
              <div className="stat-label">Breathing Practice</div>
              <div className="stat-sub">{breathing.length} sessions</div>
            </div>
            <div className="stat-card">
              <div className="stat-number">{journal.length}</div>
              <div className="stat-label">Journal Entries</div>
            </div>
            <div className="stat-card">
              <div className="stat-number">{screenings.length}</div>
              <div className="stat-label">Saved Screenings</div>
              <div className="stat-sub">{phq9Count} PHQ-9 · {gad7Count} GAD-7</div>
            </div>
          </div>

          <div className="grid-2">
            <div className="card-inner">
              <div className="section-heading">
                <h3>30-Day Mood Trend</h3>
              </div>
              {moodChart.length > 0 ? (
                <div className="chart-box">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={moodChart} margin={{ top: 8, right: 14, left: -16, bottom: 0 }}>
                      <defs>
                        <linearGradient id="repMoodRef" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#6C63FF" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#6C63FF" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4e7f0" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 12, fill: "#787e92" }} axisLine={false} tickLine={false} />
                      <YAxis domain={[1, 10]} ticks={[1, 4, 7, 10]} tick={{ fontSize: 12, fill: "#787e92" }} axisLine={false} tickLine={false} />
                      <Tooltip formatter={(val) => [`${val} / 10`, "Mood"]} contentStyle={{ borderRadius: "12px", border: "1px solid #e4e7f0" }} />
                      <Area type="monotone" dataKey="average" stroke="#6C63FF" strokeWidth={3} fill="url(#repMoodRef)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState
                  icon={Smile}
                  title="No mood data yet"
                  description="Log moods to build your 30-day trend."
                  actions={<Link to="/mood" className="btn btn-primary btn-sm">Log Mood</Link>}
                />
              )}
            </div>

            <div className="card-inner">
              <div className="section-heading">
                <h3>Activity Breakdown</h3>
              </div>
              {moods.length + journal.length + breathing.length + screenings.length > 0 ? (
                <div className="chart-box">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={activityCounts} margin={{ top: 8, right: 14, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4e7f0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#52586c" }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#787e92" }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ borderRadius: "12px", border: "1px solid #e4e7f0" }} />
                      <Bar dataKey="count" radius={[10, 10, 0, 0]} maxBarSize={52}>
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
                  title="No activity yet"
                  description="Saved wellness records appear here automatically."
                />
              )}
            </div>
          </div>

          <div className="card-inner">
            <div className="section-heading">
              <h3>Assessment Score History</h3>
              <span className="field-helper">PHQ-9 (0–27) and GAD-7 (0–21)</span>
            </div>
            {screeningTrend.length > 0 ? (
              <div className="chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={screeningTrend} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e7f0" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 12, fill: "#787e92" }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 27]} tick={{ fontSize: 12, fill: "#787e92" }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: "12px", border: "1px solid #e4e7f0" }} />
                    <Legend />
                    <Line type="monotone" dataKey="PHQ9" name="PHQ-9" stroke="#6C63FF" strokeWidth={3} connectNulls dot={{ r: 5 }} />
                    <Line type="monotone" dataKey="GAD7" name="GAD-7" stroke="#2eb85c" strokeWidth={3} connectNulls dot={{ r: 5 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                icon={Brain}
                title="No saved screenings yet"
                description="Save PHQ-9 or GAD-7 assessments to compare scores over time."
                actions={
                  <>
                    <Link to="/phq-9" className="btn btn-primary btn-sm">PHQ-9</Link>
                    <Link to="/gad-7" className="btn btn-secondary btn-sm">GAD-7</Link>
                  </>
                }
              />
            )}
          </div>

          {moodStats?.top_emotions?.length > 0 && (
            <div className="card-inner">
              <h3 style={{ fontSize: "1.02rem", marginBottom: "0.7rem" }}>
                Most Frequent Emotions (30 Days)
              </h3>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                {moodStats.top_emotions.map((item) => (
                  <span key={item.emotion} className="badge badge-primary" style={{ fontSize: "0.86rem", padding: "0.35rem 0.85rem" }}>
                    {EMOTION_LABEL_MAP[item.emotion] || item.emotion} · {item.count}
                  </span>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
