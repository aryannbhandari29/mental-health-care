import { Link } from "react-router-dom";
import { ArrowRight, BarChart3, Info, PhoneCall, ShieldAlert } from "lucide-react";
import PageHeader from "../components/PageHeader";

export default function ModelInfoPage() {
  return (
    <div className="page-stack">
      <PageHeader
        badge={<span className="badge badge-neutral">Optional Transparency Page</span>}
        title="Model Information & Methodology"
        description="Details about the workplace survey machine learning model, dataset limitations, and supportive crisis resources."
      />

      <div className="alert alert-warm" role="note">
        <Info size={18} aria-hidden="true" />
        <div className="alert-content">
          <span className="alert-title">Educational &amp; Informational Purpose</span>
          <span>
            Mental Health Care is not a medical device or clinical diagnostic platform.
            The workplace survey model estimates historical treatment-seeking patterns —
            it does not detect depression, anxiety, or any medical condition.
          </span>
        </div>
      </div>

      <section className="card">
        <div className="section-heading">
          <div style={{ display: "flex", alignItems: "center", gap: "0.7rem" }}>
            <span className="icon-chip" aria-hidden="true"><BarChart3 size={19} /></span>
            <div>
              <h2>Workplace Survey Model Summary</h2>
              <p>Separate from validated PHQ-9 and GAD-7 screening assessments</p>
            </div>
          </div>
          <Link to="/assessment" className="btn btn-secondary btn-sm">
            Open Workplace Survey <ArrowRight size={14} />
          </Link>
        </div>

        <p style={{ fontSize: "0.91rem", color: "var(--text-secondary)", marginBottom: "1rem" }}>
          Trained on the publicly licensed <strong>OSMI 2014 Mental Health in Tech Survey</strong>{" "}
          (CC BY 4.0 / CC-BY-SA 4.0, Open Sourcing Mental Illness — 1,259 responses).
          Preprocessing (imputation and one-hot encoding) is fitted strictly on the
          training split (1,007 rows) and evaluated on an untouched hold-out test split
          (252 rows) using a reproducible Random Forest classifier.
        </p>

        <div className="grid-4" style={{ marginBottom: "1.2rem" }}>
          <div className="answer-item">
            <span className="answer-q">Test Accuracy</span>
            <span className="answer-a" style={{ fontSize: "1.3rem", color: "var(--primary-dark)" }}>80.95%</span>
          </div>
          <div className="answer-item">
            <span className="answer-q">Precision (Yes)</span>
            <span className="answer-a" style={{ fontSize: "1.3rem", color: "var(--primary-dark)" }}>79.41%</span>
          </div>
          <div className="answer-item">
            <span className="answer-q">Recall (Yes)</span>
            <span className="answer-a" style={{ fontSize: "1.3rem", color: "var(--primary-dark)" }}>84.38%</span>
          </div>
          <div className="answer-item">
            <span className="answer-q">F1-Score (Yes)</span>
            <span className="answer-a" style={{ fontSize: "1.3rem", color: "var(--primary-dark)" }}>81.82%</span>
          </div>
        </div>

        <h3 style={{ fontSize: "0.96rem" }}>Confusion Matrix (Held-Out Test Set, n = 252)</h3>
        <table className="matrix-table">
          <thead>
            <tr>
              <th>Actual \ Predicted</th>
              <th>No</th>
              <th>Yes</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>No</th>
              <td className="matrix-diag">96</td>
              <td>28</td>
            </tr>
            <tr>
              <th>Yes</th>
              <td>20</td>
              <td className="matrix-diag">108</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="card">
        <div className="section-heading">
          <div style={{ display: "flex", alignItems: "center", gap: "0.7rem" }}>
            <span className="icon-chip peach" aria-hidden="true"><ShieldAlert size={19} /></span>
            <div>
              <h2>Key Limitations</h2>
            </div>
          </div>
        </div>
        <ul style={{ margin: 0, paddingLeft: "1.2rem", color: "var(--text-secondary)", display: "flex", flexDirection: "column", gap: "0.45rem", fontSize: "0.91rem" }}>
          <li>Responses were collected in 2014 and may not reflect current workplace norms or policies.</li>
          <li>The sample consists primarily of English-speaking technology workers (mostly US and UK).</li>
          <li>The target reflects self-reported treatment seeking, not whether a person has a mental health condition.</li>
          <li>Estimated class probabilities reflect decision-tree vote distributions, not clinical certainty.</li>
        </ul>
      </section>

      <section className="card">
        <div className="section-heading">
          <div style={{ display: "flex", alignItems: "center", gap: "0.7rem" }}>
            <span className="icon-chip mint" aria-hidden="true"><PhoneCall size={19} /></span>
            <div>
              <h2>Support &amp; Crisis Resources</h2>
            </div>
          </div>
        </div>
        <div className="safety-resources">
          <div className="safety-resource-item">
            <strong>India — Tele-MANAS / Kiran</strong>
            <span className="safety-contact">14416 or 1-800-891-4416</span>
            <span className="safety-details">24/7 confidential national support</span>
          </div>
          <div className="safety-resource-item">
            <strong>US &amp; Canada — 988 Lifeline</strong>
            <span className="safety-contact">Call or text 988</span>
            <span className="safety-details">24/7 free, confidential support</span>
          </div>
          <div className="safety-resource-item">
            <strong>UK — NHS 111 / Samaritans</strong>
            <span className="safety-contact">111 or 116 123</span>
            <span className="safety-details">24/7 confidential mental health support</span>
          </div>
          <div className="safety-resource-item">
            <strong>International Directory</strong>
            <a href="https://findahelpline.com/" target="_blank" rel="noopener noreferrer">
              findahelpline.com
            </a>
            <span className="safety-details">Find confidential support worldwide</span>
          </div>
        </div>
      </section>
    </div>
  );
}
