import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const LABEL_MAP = {
  Yes: "Yes (Treatment Pattern)",
  No: "No (Non-Treatment Pattern)",
};

const COLOR_MAP = {
  Yes: "#6C63FF",
  No: "#4ECDC4",
};

function formatPercent(value) {
  return `${(value * 100).toFixed(1)}%`;
}

export default function ProbabilityCharts({ estimatedProbabilities }) {
  const entries = Object.entries(estimatedProbabilities || {});
  if (entries.length === 0) return null;

  const chartData = entries.map(([key, value]) => ({
    key,
    name: LABEL_MAP[key] || key,
    shortName: key,
    probability: Number(value),
    percentage: Number((Number(value) * 100).toFixed(1)),
    color: COLOR_MAP[key] || "#787e92",
  }));

  return (
    <div className="grid-2">
      <div className="card-inner">
        <h3 style={{ fontSize: "1.02rem", marginBottom: "0.2rem" }}>Probability Distribution</h3>
        <p className="field-helper" style={{ marginBottom: "0.65rem" }}>
          Estimated pattern likelihoods across survey groups.
        </p>
        <div className="chart-box">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartData}
                dataKey="percentage"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={56}
                outerRadius={88}
                paddingAngle={3}
                strokeWidth={2}
                stroke="#ffffff"
              >
                {chartData.map((entry) => (
                  <Cell key={entry.key} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value) => [`${value}%`, "Estimated Likelihood"]}
                contentStyle={{ borderRadius: "12px", border: "1px solid #e4e7f0" }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="prob-legend">
          {chartData.map((entry) => (
            <span key={entry.key}>
              <span className="prob-dot" style={{ backgroundColor: entry.color }} aria-hidden="true" />
              {entry.shortName}: <strong>{formatPercent(entry.probability)}</strong>
            </span>
          ))}
        </div>
      </div>

      <div className="card-inner">
        <h3 style={{ fontSize: "1.02rem", marginBottom: "0.2rem" }}>Group Comparison</h3>
        <p className="field-helper" style={{ marginBottom: "0.65rem" }}>
          Relative distribution across response categories (sums to 100%).
        </p>
        <div className="chart-box">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} layout="vertical" margin={{ top: 18, right: 26, left: 8, bottom: 18 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e4e7f0" horizontal={false} />
              <XAxis type="number" domain={[0, 100]} tickFormatter={(val) => `${val}%`} tick={{ fontSize: 12, fill: "#787e92" }} />
              <YAxis type="category" dataKey="shortName" width={54} tick={{ fontSize: 13, fontWeight: 600, fill: "#1a1a2e" }} />
              <Tooltip
                formatter={(value) => [`${value}%`, "Estimated Likelihood"]}
                contentStyle={{ borderRadius: "12px", border: "1px solid #e4e7f0" }}
              />
              <Bar dataKey="percentage" radius={[0, 10, 10, 0]} barSize={36}>
                {chartData.map((entry) => (
                  <Cell key={entry.key} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
