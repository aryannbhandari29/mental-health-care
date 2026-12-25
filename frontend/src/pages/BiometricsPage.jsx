import { Activity, Footprints, Heart, Moon, Watch } from "lucide-react";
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
    <section className="card page-stack">
      <PageHeader
        title="Biometrics"
        description="View physical wellness indicators alongside your emotional check-ins once a compatible source is connected."
        actions={<span className="badge badge-neutral">No device connected</span>}
      />

      <div className="stats-grid">
        {BIOMETRIC_METRICS.map((item) => {
          const Icon = item.Icon;
          return (
            <div key={item.label} className="metric-box">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.35rem" }}>
                <span className={`icon-chip${item.tone ? ` ${item.tone}` : ""}`} aria-hidden="true">
                  <Icon size={18} />
                </span>
                <span className="badge badge-neutral">{item.unit}</span>
              </div>
              <span className="metric-label">{item.label}</span>
              <div className="metric-value">—</div>
              <span className="metric-sub">Awaiting source</span>
            </div>
          );
        })}
      </div>

      <EmptyState
        icon={Watch}
        title="No biometric measurements available yet"
        description="Wearable and biometric syncing is not yet connected in this version of Mental Health Care. We never show placeholder or estimated health readings."
      />
    </section>
  );
}
