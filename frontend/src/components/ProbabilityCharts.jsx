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
  Yes: "#b86f35",
  No: "#1f5f5b",
};

function formatPercent(value) {
  return `${(value * 100).toFixed(1)}%`;
}

export default function ProbabilityCharts({ estimatedProbabilities }) {
  const entries = Object.entries(estimatedProbabilities || {});
  if (entries.length === 0) {
    return null;
  }

  const chartData = entries.map(([key, value]) => ({
    key,
    name: LABEL_MAP[key] || key,
    shortName: key,
    probability: Number(value),
    percentage: Number((Number(value) * 100).toFixed(1)),
    color: COLOR_MAP[key] || "#52646b",
  }));

  return (
    <div className="grid-2">
      <div className="card chart-card">
        <h3>Probability Distribution</h3>
        <p style={{ fontSize: "0.88rem", color: "var(--text-secondary)" }}>
          Estimated class probabilities returned by the Random Forest model.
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
                innerRadius={58}
                outerRadius={92}
                paddingAngle={3}
                strokeWidth={2}
                stroke="#ffffff"
              >
                {chartData.map((entry) => (
                  <Cell key={entry.key} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value) => [`${value}%`, "Estimated Probability"]}
                contentStyle={{
                  borderRadius: "10px",
                  border: "1px solid #dde6e0",
                  boxShadow: "0 6px 20px rgba(24,48,44,0.08)",
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="prob-legend">
          {chartData.map((entry) => (
            <span key={entry.key}>
              <span
                className="prob-dot"
                style={{ backgroundColor: entry.color }}
                aria-hidden="true"
              />
              {entry.shortName}: <strong>{formatPercent(entry.probability)}</strong>
            </span>
          ))}
        </div>
      </div>

      <div className="card chart-card">
        <h3>Class Comparison</h3>
        <p style={{ fontSize: "0.88rem", color: "var(--text-secondary)" }}>
          Relative likelihood across survey target classes (sums to 100%).
        </p>
        <div className="chart-box">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              layout="vertical"
              margin={{ top: 18, right: 28, left: 8, bottom: 18 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e4ece7" horizontal={false} />
              <XAxis
                type="number"
                domain={[0, 100]}
                tickFormatter={(val) => `${val}%`}
                tick={{ fontSize: 12, fill: "#4c615c" }}
              />
              <YAxis
                type="category"
                dataKey="shortName"
                width={54}
                tick={{ fontSize: 13, fontWeight: 600, fill: "#1c2c29" }}
              />
              <Tooltip
                formatter={(value) => [`${value}%`, "Estimated Probability"]}
                contentStyle={{
                  borderRadius: "10px",
                  border: "1px solid #dde6e0",
                  boxShadow: "0 6px 20px rgba(24,48,44,0.08)",
                }}
              />
              <Bar dataKey="percentage" radius={[0, 8, 8, 0]} barSize={36}>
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
