import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Info,
  Lock,
  MessageCircleHeart,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  deleteAssessmentById,
  deleteBreathingSessionById,
  deleteJournalEntryById,
  deleteMoodEntryById,
  deleteScreeningById,
  fetchAssessments,
  fetchBreathingSessions,
  fetchJournalEntries,
  fetchMoodEntries,
  fetchScreenings,
} from "../services/api";
import Modal from "../components/Modal";
import NotificationToast from "../components/NotificationToast";
import PageHeader from "../components/PageHeader";
import StatusAlert from "../components/StatusAlert";

export default function SettingsPage() {
  const [counts, setCounts] = useState({
    screenings: 0,
    moods: 0,
    journal: 0,
    breathing: 0,
    workplace: 0,
  });
  const [records, setRecords] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [toast, setToast] = useState(null);

  const loadCounts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [sRes, mRes, jRes, bRes, aRes] = await Promise.all([
        fetchScreenings(),
        fetchMoodEntries("all"),
        fetchJournalEntries(),
        fetchBreathingSessions(),
        fetchAssessments(),
      ]);
      const data = {
        screenings: Array.isArray(sRes?.screenings) ? sRes.screenings : [],
        moods: Array.isArray(mRes?.moods) ? mRes.moods : [],
        journal: Array.isArray(jRes?.entries) ? jRes.entries : [],
        breathing: Array.isArray(bRes?.sessions) ? bRes.sessions : [],
        workplace: Array.isArray(aRes?.assessments) ? aRes.assessments : [],
      };
      setRecords(data);
      setCounts({
        screenings: data.screenings.length,
        moods: data.moods.length,
        journal: data.journal.length,
        breathing: data.breathing.length,
        workplace: data.workplace.length,
      });
    } catch (err) {
      setError(err.message || "Could not fetch saved record summary.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCounts();
  }, [loadCounts]);

  const totalSaved =
    counts.screenings +
    counts.moods +
    counts.journal +
    counts.breathing +
    counts.workplace;

  async function handleDeleteAll() {
    if (!records) return;
    setClearing(true);
    setError("");
    try {
      await Promise.all([
        ...records.screenings.map((r) => deleteScreeningById(r.id)),
        ...records.moods.map((r) => deleteMoodEntryById(r.id)),
        ...records.journal.map((r) => deleteJournalEntryById(r.id)),
        ...records.breathing.map((r) => deleteBreathingSessionById(r.id)),
        ...records.workplace.map((r) => deleteAssessmentById(r.id)),
      ]);
      setModalOpen(false);
      setToast({ variant: "success", message: "All saved records have been deleted." });
      await loadCounts();
    } catch (err) {
      setError(err.message || "Some records could not be deleted.");
    } finally {
      setClearing(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="Settings & Privacy"
        description="Understand how your data is handled and manage your saved records."
      />

      {error && <StatusAlert variant="error" message={error} />}

      <section className="card">
        <div className="section-heading">
          <div style={{ display: "flex", alignItems: "center", gap: "0.7rem" }}>
            <span className="icon-chip" aria-hidden="true"><Lock size={19} /></span>
            <div>
              <h2>Data Storage &amp; Consent</h2>
              <p>Clear choices before anything is remembered</p>
            </div>
          </div>
        </div>
        <div className="setting-row">
          <div className="setting-copy">
            <strong>Explicit Opt-In Consent</strong>
            <span>
              Assessments, mood entries, journal reflections, and breathing sessions are
              only saved after you actively check the consent box.
            </span>
          </div>
          <span className="badge badge-mint">Always On</span>
        </div>
        <div className="setting-row">
          <div className="setting-copy">
            <strong>Browser Storage</strong>
            <span>
              Your session responses and chat messages are not written to browser
              storage or cookies.
            </span>
          </div>
          <span className="badge badge-lavender">Session Only</span>
        </div>
        <div className="setting-row">
          <div className="setting-copy">
            <strong>Account Sign-In</strong>
            <span>
              User accounts and multi-user authentication are not yet enabled in this
              personal edition. Please use this app in a trusted private environment.
            </span>
          </div>
          <span className="badge badge-neutral">Single User</span>
        </div>
      </section>

      <section className="card">
        <div className="section-heading">
          <div style={{ display: "flex", alignItems: "center", gap: "0.7rem" }}>
            <span className="icon-chip peach" aria-hidden="true"><MessageCircleHeart size={19} /></span>
            <div>
              <h2>AI Support Data Sharing</h2>
              <p>How conversations are handled when using AI Support</p>
            </div>
          </div>
        </div>
        <p style={{ fontSize: "0.91rem", color: "var(--text-secondary)", lineHeight: 1.6 }}>
          When you send a message in <strong>AI Support</strong>, only the messages from
          your current chat session are sent to the configured AI provider to generate a
          reply. Your saved journal entries, mood logs, and assessment records are{" "}
          <strong>never</strong> shared with the AI assistant automatically. AI responses
          are supportive and informational — never a clinical diagnosis or emergency
          service.
        </p>
      </section>

      <section className="card">
        <div className="section-heading">
          <div style={{ display: "flex", alignItems: "center", gap: "0.7rem" }}>
            <span className="icon-chip mint" aria-hidden="true"><ShieldCheck size={19} /></span>
            <div>
              <h2>Saved Record Management</h2>
              <p>Review or remove the information currently stored</p>
            </div>
          </div>
          <Link to="/history" className="section-link">
            Open History <ArrowRight size={14} />
          </Link>
        </div>

        {!loading && (
          <div className="grid-4" style={{ marginBottom: "1.1rem" }}>
            <div className="answer-item">
              <span className="answer-q">Assessments</span>
              <span className="answer-a">{counts.screenings}</span>
            </div>
            <div className="answer-item">
              <span className="answer-q">Mood Entries</span>
              <span className="answer-a">{counts.moods}</span>
            </div>
            <div className="answer-item">
              <span className="answer-q">Journal Entries</span>
              <span className="answer-a">{counts.journal}</span>
            </div>
            <div className="answer-item">
              <span className="answer-q">Breathing / Survey</span>
              <span className="answer-a">{counts.breathing + counts.workplace}</span>
            </div>
          </div>
        )}

        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.65rem" }}>
          <button
            type="button"
            className="btn btn-danger-outline btn-sm"
            disabled={loading || totalSaved === 0}
            onClick={() => setModalOpen(true)}
          >
            <Trash2 size={15} aria-hidden="true" />
            Delete All Saved Records ({totalSaved})
          </button>
        </div>
      </section>

      <section className="card">
        <div className="record-header" style={{ alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <span className="icon-chip" aria-hidden="true"><Info size={19} /></span>
            <div>
              <h2 style={{ fontSize: "1.05rem" }}>Additional Tools &amp; Transparency</h2>
              <p style={{ fontSize: "0.86rem", color: "var(--text-muted)" }}>
                View workplace survey methodology, evaluation details, and crisis resources.
              </p>
            </div>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.55rem" }}>
            <Link to="/assessment" className="btn btn-secondary btn-sm">
              Workplace Survey
            </Link>
            <Link to="/model-info" className="btn btn-secondary btn-sm">
              Model Information
            </Link>
          </div>
        </div>
      </section>

      <Modal
        open={modalOpen}
        title="Delete all saved records?"
        onClose={() => !clearing && setModalOpen(false)}
        actions={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)} disabled={clearing}>
              Cancel
            </button>
            <button type="button" className="btn btn-danger" onClick={handleDeleteAll} disabled={clearing}>
              {clearing ? "Deleting..." : "Yes, Delete Everything"}
            </button>
          </>
        }
      >
        <p style={{ fontSize: "0.92rem", color: "var(--text-secondary)" }}>
          This will permanently remove all <strong>{totalSaved}</strong> saved assessments,
          mood logs, journal entries, breathing sessions, and survey records. This action
          cannot be undone.
        </p>
      </Modal>

      <NotificationToast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
