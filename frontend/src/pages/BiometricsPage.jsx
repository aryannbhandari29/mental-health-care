import { Activity, Heart, Moon, Footprints, Watch } from "lucide-react";
import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";

const BIOMETRIC_METRICS = [
  { label: "Resting Heart Rate", unit: "bpm", Icon: Heart, tone: "peach" },
  { label: "Sleep Duration", unit: "hrs / night", Icon: Moon, tone: "" },
  { label: "Heart Rate Variability", unit: "ms", Icon: Activity, tone: "mint" },
  { label: "Daily Steps", unit: "steps", Icon: Footprints, tone: "" },
];

export default function BiometricsPage() {
  return (
    <div className="page-stack">
      <PageHeader
        title="Biometrics"
        description="Track physiological wellness indicators alongside your emotional check-ins when a compatible device is connected."
        actions={<span className="badge badge-neutral">No device connected</span>}
      />

      <div className="grid-4">
        {BIOMETRIC_METRICS.map((item) => {
          const Icon = item.Icon;
          return (
            <div key={item.label} className="card metric-card">
              <div className="metric-card-top">
                <span className={`icon-chip${item.tone ? ` ${item.tone}` : ""}`} aria-hidden="true">
                  <Icon size={19} />
                </span>
                <span className="badge badge-neutral">{item.unit}</span>
              </div>
              <span className="metric-label">{item.label}</span>
              <div className="metric-value">—</div>
              <span className="metric-sub">Awaiting connected source</span>
            </div>
          );
        })}
      </div>

      <EmptyState
        icon={Watch}
        title="No biometric measurements available yet"
        description="Wearable and biometric syncing is not yet connected in this version of Mental Health Care. We never display placeholder or estimated health readings."
      />

      <section className="card">
        <div className="section-heading">
          <div>
            <h2>Planned Metric Support</h2>
            <p>Future wearable integrations will focus on clear, user-consented wellness signals.</p>
          </div>
        </div>
        <div className="grid-2">
          <div className="suggestion-item">
            <span className="icon-chip" aria-hidden="true">
              <Moon size={18} />
            </span>
            <div>
              <strong>Sleep Quality &amp; Duration</strong>
              <p>Observe how rest patterns relate to daily mood scores over time.</p>
            </div>
          </div>
          <div className="suggestion-item">
            <span className="icon-chip mint" aria-hidden="true">
              <Activity size={18} />
            </span>
            <div>
              <strong>Recovery &amp; Heart Rate Trends</strong>
              <p>Review resting heart rate and variability summaries strictly with your consent.</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
