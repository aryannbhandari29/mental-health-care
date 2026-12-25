import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  Calendar,
  Loader2,
  Lock,
  Pencil,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { EMOTION_LABEL_MAP, EMOTION_OPTIONS } from "../config/wellnessConfig";
import {
  createJournalEntry,
  deleteJournalEntryById,
  fetchJournalEntries,
  updateJournalEntry,
} from "../services/api";
import ConfirmDeleteButton from "../components/ConfirmDeleteButton";
import EmotionPicker from "../components/EmotionPicker";
import EmptyState from "../components/EmptyState";
import NotificationToast from "../components/NotificationToast";
import PageHeader from "../components/PageHeader";
import { SkeletonCard } from "../components/SkeletonCard";
import StatusAlert from "../components/StatusAlert";

function formatTimestamp(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export default function JournalPage() {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [emotionFilter, setEmotionFilter] = useState("");

  const [editingId, setEditingId] = useState(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [emotions, setEmotions] = useState([]);
  const [consent, setConsent] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const loadEntries = useCallback(async (searchVal, emotionVal) => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchJournalEntries({ search: searchVal, emotion: emotionVal });
      setEntries(Array.isArray(data?.entries) ? data.entries : []);
    } catch (err) {
      setError(err.message || "Could not load journal entries.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadEntries(search, emotionFilter);
    }, 180);
    return () => clearTimeout(timer);
  }, [search, emotionFilter, loadEntries]);

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setContent("");
    setEmotions([]);
    setConsent(false);
  }

  function startEdit(entry) {
    setEditingId(entry.id);
    setTitle(entry.title);
    setContent(entry.content);
    setEmotions(Array.isArray(entry.emotions) ? entry.emotions : []);
    setConsent(false);
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!title.trim()) {
      setError("Please add a short title for your reflection.");
      return;
    }
    if (!content.trim()) {
      setError("Please write something before saving.");
      return;
    }
    if (!consent) {
      setError("Please check the consent box before saving.");
      return;
    }

    setSubmitting(true);
    try {
      if (editingId) {
        await updateJournalEntry(editingId, { consent: true, title, content, emotions });
        setToast({ variant: "success", message: "Journal entry updated." });
      } else {
        await createJournalEntry({ consent: true, title, content, emotions });
        setToast({ variant: "success", message: "Journal entry saved privately." });
      }
      resetForm();
      await loadEntries(search, emotionFilter);
    } catch (err) {
      setError(err.message || "Could not save your journal entry.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id) {
    setDeletingId(id);
    try {
      await deleteJournalEntryById(id);
      if (editingId === id) resetForm();
      setToast({ variant: "success", message: "Journal entry deleted." });
      await loadEntries(search, emotionFilter);
    } catch (err) {
      setError(err.message || "Could not delete journal entry.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="Journal"
        description="A calm, distraction-free space for private thoughts and daily reflections."
        actions={
          <span className="badge badge-mint">
            <Lock size={13} aria-hidden="true" />
            Private · Never sent to AI
          </span>
        }
      />

      {error && <StatusAlert variant="error" message={error} />}

      <form className="card card-elevated form-stack" onSubmit={handleSubmit} noValidate>
        <div className="section-heading" style={{ marginBottom: 0 }}>
          <h2>{editingId ? "Edit Reflection" : "New Reflection"}</h2>
          {editingId && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetForm}>
              <X size={15} aria-hidden="true" />
              Cancel
            </button>
          )}
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="journal-title">
            Title
          </label>
          <input
            id="journal-title"
            type="text"
            maxLength={150}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Name this thought or moment..."
            className="text-input"
          />
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="journal-content">
            Reflection
          </label>
          <textarea
            id="journal-content"
            rows={5}
            maxLength={10000}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write freely at your own pace..."
            className="textarea-input"
            style={{ minHeight: "150px" }}
          />
          <span className="field-helper">{content.length} / 10000</span>
        </div>

        <div className="field-group">
          <span className="field-label" id="journal-emotions-lbl">
            Emotion Tags <span className="field-optional">(Optional)</span>
          </span>
          <EmotionPicker
            selected={emotions}
            onChange={setEmotions}
            labelId="journal-emotions-lbl"
          />
        </div>

        <div className="consent-box">
          <label className="consent-checkbox">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>
              I consent to {editingId ? "updating" : "saving"} this entry in my private
              journal.
            </span>
          </label>
          <div>
            <button type="submit" className="btn btn-primary" disabled={submitting || !consent}>
              {submitting ? (
                <>
                  <Loader2 size={16} className="spinner" aria-hidden="true" />
                  Saving...
                </>
              ) : (
                <>
                  <ShieldCheck size={16} aria-hidden="true" />
                  {editingId ? "Save Changes" : "Save Entry"}
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      <section className="page-stack" style={{ gap: "1rem" }}>
        <div className="filter-row">
          <div className="search-wrap">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search your entries..."
              className="text-input"
              aria-label="Search journal entries"
            />
          </div>
          <select
            value={emotionFilter}
            onChange={(e) => setEmotionFilter(e.target.value)}
            className="select-input"
            style={{ width: "auto", minWidth: "180px" }}
            aria-label="Filter by emotion"
          >
            <option value="">All emotions</option>
            {EMOTION_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="record-list">
            <SkeletonCard lines={3} />
            <SkeletonCard lines={3} />
          </div>
        ) : entries.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title={search || emotionFilter ? "No matching entries" : "Your journal is empty"}
            description={
              search || emotionFilter
                ? "Try clearing your search or selecting another emotion tag."
                : "Write your first reflection above whenever you feel ready."
            }
          />
        ) : (
          <div className="record-list">
            {entries.map((entry) => {
              const wasEdited = entry.updated_at && entry.updated_at !== entry.created_at;
              return (
                <article key={entry.id} className="card">
                  <div className="record-header">
                    <div>
                      <h3 style={{ fontSize: "1.08rem" }}>{entry.title}</h3>
                      <span className="record-meta">
                        <Calendar size={13} aria-hidden="true" />
                        {formatTimestamp(entry.created_at)}
                        {wasEdited ? ` · Edited ${formatTimestamp(entry.updated_at)}` : ""}
                      </span>
                    </div>
                    <div className="record-actions">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => startEdit(entry)}
                      >
                        <Pencil size={14} aria-hidden="true" />
                        Edit
                      </button>
                      <ConfirmDeleteButton
                        onConfirm={() => handleDelete(entry.id)}
                        loading={deletingId === entry.id}
                        itemName={`journal entry "${entry.title}"`}
                      />
                    </div>
                  </div>
                  {entry.emotions?.length > 0 && (
                    <div className="tag-row">
                      {entry.emotions.map((tag) => (
                        <span key={tag} className="badge badge-lavender">
                          {EMOTION_LABEL_MAP[tag] || tag}
                        </span>
                      ))}
                    </div>
                  )}
                  <p
                    style={{
                      marginTop: "0.8rem",
                      whiteSpace: "pre-wrap",
                      wordBreak: "break-word",
                      color: "var(--text-secondary)",
                      fontSize: "0.93rem",
                      lineHeight: 1.65,
                    }}
                  >
                    {entry.content}
                  </p>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <NotificationToast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
