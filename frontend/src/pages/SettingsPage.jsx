import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Info, Lock, MessageCircleHeart, ShieldCheck, Trash2 } from "lucide-react";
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
  const [counts, setCounts] = useState({ screenings: 0, moods: 0, journal: 0, breathing: 0, workplace: 0 });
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
      setError(err.message || "Could not load saved record summary.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCounts();
  }, [loadCounts]);

  const totalSaved =
    counts.screenings + counts.moods + counts.journal + counts.breathing + counts.workplace;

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
    <section className="card page-stack">
      <PageHeader
        title="Settings & Privacy"
        description="Manage your saved records and understand how your information is handled."
      />

      {error && <StatusAlert variant="error" message={error} />}

      <div className="card-inner">
        <div className="section-heading">
          <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
            <span className="icon-chip" aria-hidden="true"><Lock size={18} /></span>
            <h3>Data Storage &amp; Consent</h3>
          </div>
        </div>
        <div className="setting-row">
          <div className="setting-copy">
            <strong>Opt-In Consent</strong>
            <span>Assessments, moods, journal entries, and breathing sessions are saved only when you check consent.</span>
          </div>
          <span className="badge badge-success">Always On</span>
        </div>
        <div className="setting-row">
          <div className="setting-copy">
            <strong>Browser Storage</strong>
            <span>Chat messages and unsaved responses are kept only in your active session.</span>
          </div>
          <span className="badge badge-primary">Session Only</span>
        </div>
        <div className="setting-row">
          <div className="setting-copy">
            <strong>User Accounts</strong>
            <span>Authentication is not enabled in this single-user edition. Use on a trusted private device.</span>
          </div>
          <span className="badge badge-neutral">Single User</span>
        </div>
      </div>

      <div className="card-inner">
        <div className="section-heading">
          <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
            <span className="icon-chip peach" aria-hidden="true"><MessageCircleHeart size={18} /></span>
            <h3>AI Support Data Sharing</h3>
          </div>
        </div>
        <p style={{ fontSize: "0.92rem", color: "var(--text-secondary)" }}>
          Only the messages from your active AI Support conversation are sent to the configured AI
          provider to generate replies. Your saved journal entries, mood logs, and assessments are{" "}
          <strong>never</strong> sent to AI Support automatically.
        </p>
      </div>

      <div className="card-inner">
        <div className="section-heading">
          <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
            <span className="icon-chip mint" aria-hidden="true"><ShieldCheck size={18} /></span>
            <h3>Saved Records</h3>
          </div>
          <Link to="/history" className="section-link">
            Open History <ArrowRight size={14} />
          </Link>
        </div>

        {!loading && (
          <div className="stats-grid" style={{ marginBottom: "1rem" }}>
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

      <div className="card-inner">
        <div className="record-header" style={{ alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.7rem" }}>
            <span className="icon-chip" aria-hidden="true"><Info size={18} /></span>
            <div>
              <strong>Additional Information</strong>
              <p className="field-helper">Workplace survey methodology, limitations, and crisis resources.</p>
            </div>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.55rem" }}>
            <Link to="/assessment" className="btn btn-secondary btn-sm">Workplace Survey</Link>
            <Link to="/model-info" className="btn btn-secondary btn-sm">Model Information</Link>
          </div>
        </div>
      </div>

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
        <p style={{ fontSize: "0.93rem", color: "var(--text-secondary)" }}>
          This will permanently remove all <strong>{totalSaved}</strong> saved assessments, mood logs,
          journal entries, breathing sessions, and survey records. This cannot be undone.
        </p>
      </Modal>

      <NotificationToast toast={toast} onDismiss={() => setToast(null)} />
    </section>
  );
}
