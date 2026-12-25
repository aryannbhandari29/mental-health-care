import { Database, Lock, PhoneCall, ShieldAlert, ShieldCheck } from "lucide-react";
import DisclaimerBanner from "../components/DisclaimerBanner";

export default function AboutPage() {
  return (
    <div className="about-stack">
      <div className="section-header" style={{ marginBottom: 0 }}>
        <span className="eyebrow">Transparency &amp; Ethics</span>
        <h1>About Mental Health Care</h1>
        <p>
          An educational full-stack web application demonstrating clean architecture,
          privacy-first persistence, and responsible machine learning communication.
        </p>
      </div>

      <DisclaimerBanner title="Medical &amp; Educational Disclaimer">
        Mental Health Care is <strong>not</strong> a medical device, screening tool,
        or substitute for professional mental health diagnosis or treatment. The
        machine learning model learns statistical patterns from historical survey
        responses and can make mistakes for any individual. Always consult a licensed
        healthcare professional for medical advice.
      </DisclaimerBanner>

      <section className="grid-2">
        <div className="card">
          <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", marginBottom: "0.85rem" }}>
            <span className="icon-chip" aria-hidden="true">
              <Lock size={19} />
            </span>
            <h2 style={{ fontSize: "1.2rem" }}>Privacy Principles</h2>
          </div>
          <ul style={{ margin: 0, paddingLeft: "1.2rem", color: "var(--text-secondary)", display: "flex", flexDirection: "column", gap: "0.45rem" }}>
            <li>
              <strong>Zero automatic persistence:</strong> Submitting the assessment
              calls <code>POST /api/predict</code> and returns the estimate without
              saving anything to SQLite.
            </li>
            <li>
              <strong>Explicit opt-in consent:</strong> Saving requires checking a
              consent box and triggers a separate <code>POST /api/assessments</code>{" "}
              request with <code>consent: true</code>.
            </li>
            <li>
              <strong>Minimal data collection:</strong> Names, email addresses, and
              other personal identifiers are rejected by the backend validators.
            </li>
            <li>
              <strong>User deletion control:</strong> Saved records can be viewed and
              permanently removed via <code>DELETE /api/assessments/&#123;id&#125;</code>.
            </li>
          </ul>
        </div>

        <div className="card">
          <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", marginBottom: "0.85rem" }}>
            <span className="icon-chip warm" aria-hidden="true">
              <ShieldAlert size={19} />
            </span>
            <h2 style={{ fontSize: "1.2rem" }}>Known Limitations</h2>
          </div>
          <ul style={{ margin: 0, paddingLeft: "1.2rem", color: "var(--text-secondary)", display: "flex", flexDirection: "column", gap: "0.45rem" }}>
            <li>
              <strong>Historical sample:</strong> Data was collected in 2014 and may
              not reflect today&apos;s workplace policies or attitudes.
            </li>
            <li>
              <strong>Narrow population:</strong> Respondents came primarily from the
              tech industry in English-speaking regions (especially the US and UK).
            </li>
            <li>
              <strong>Survey target:</strong> The model estimates patterns associated
              with self-reported treatment seeking — not whether someone &ldquo;has&rdquo;
              a condition or needs care.
            </li>
            <li>
              <strong>Estimated probabilities:</strong> Output probabilities are model
              estimates derived from decision-tree votes, not clinical certainty.
            </li>
          </ul>
        </div>
      </section>

      <section className="card">
        <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", marginBottom: "0.5rem" }}>
          <span className="icon-chip" aria-hidden="true">
            <Database size={19} />
          </span>
          <h2 style={{ fontSize: "1.25rem" }}>Model &amp; Dataset Summary</h2>
        </div>
        <p style={{ color: "var(--text-secondary)", fontSize: "0.94rem" }}>
          Trained offline on the <strong>OSMI 2014 Mental Health in Tech Survey</strong>{" "}
          (CC BY 4.0 / CC-BY-SA 4.0, Open Sourcing Mental Illness — 1,259 usable
          responses, stratified 80/20 split: 1,007 train / 252 held-out test,{" "}
          <code>random_state=42</code>). Preprocessing is fitted strictly on the
          training split inside a scikit-learn pipeline.
        </p>

        <div className="metrics-grid">
          <div className="metric-tile">
            <strong>80.95%</strong>
            <span>Test Accuracy</span>
          </div>
          <div className="metric-tile">
            <strong>79.41%</strong>
            <span>Precision (Yes)</span>
          </div>
          <div className="metric-tile">
            <strong>84.38%</strong>
            <span>Recall (Yes)</span>
          </div>
          <div className="metric-tile">
            <strong>81.82%</strong>
            <span>F1-Score (Yes)</span>
          </div>
        </div>

        <div style={{ marginTop: "1.25rem" }}>
          <h3 style={{ fontSize: "1rem" }}>
            Confusion Matrix (Held-Out Test Set, n = 252)
          </h3>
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
          <p style={{ marginTop: "0.65rem", fontSize: "0.84rem", color: "var(--text-muted)" }}>
            Model version: <code>osmi-rf-1.0.0</code> · Algorithm:{" "}
            <code>RandomForestClassifier</code> · 5-fold CV train accuracy:{" "}
            <code>81.83% ± 1.80%</code>.
          </p>
        </div>
      </section>

      <section className="card">
        <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", marginBottom: "0.35rem" }}>
          <span className="icon-chip warm" aria-hidden="true">
            <PhoneCall size={19} />
          </span>
          <h2 style={{ fontSize: "1.25rem" }}>Support &amp; Crisis Resources</h2>
        </div>
        <p style={{ color: "var(--text-secondary)", fontSize: "0.93rem" }}>
          If you or someone you know is struggling or in immediate crisis, please reach
          out to a trusted person or free confidential helpline right away:
        </p>

        <div className="resource-list">
          <div className="resource-item">
            <strong>International Directory</strong>
            <span style={{ fontSize: "0.88rem", color: "var(--text-secondary)" }}>
              Find free, confidential crisis support in your country.
            </span>
            <a
              href="https://findahelpline.com/"
              target="_blank"
              rel="noopener noreferrer"
            >
              findahelpline.com
            </a>
          </div>

          <div className="resource-item">
            <strong>India — Tele-MANAS / Kiran</strong>
            <span style={{ fontSize: "0.88rem", color: "var(--text-secondary)" }}>
              24/7 national mental health helpline: <strong>14416</strong> or{" "}
              <strong>1-800-891-4416</strong>
            </span>
          </div>

          <div className="resource-item">
            <strong>US &amp; Canada — 988 Lifeline</strong>
            <span style={{ fontSize: "0.88rem", color: "var(--text-secondary)" }}>
              Call or text <strong>988</strong> (24/7, free and confidential).
            </span>
          </div>

          <div className="resource-item">
            <strong>UK — NHS 111 / Samaritans</strong>
            <span style={{ fontSize: "0.88rem", color: "var(--text-secondary)" }}>
              Call <strong>111</strong> (mental health option) or Samaritans at{" "}
              <strong>116 123</strong>.
            </span>
          </div>
        </div>
      </section>

      <section className="card" style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
        <ShieldCheck size={22} color="var(--primary)" aria-hidden="true" />
        <p style={{ fontSize: "0.92rem", color: "var(--text-secondary)" }}>
          <strong>Technology Stack:</strong> React + Vite + CSS (Frontend) · Python +
          Flask (REST API) · scikit-learn Random Forest + Pandas/NumPy (ML) · Built-in{" "}
          <code>sqlite3</code> (Local Persistence).
        </p>
      </section>
    </div>
  );
}
