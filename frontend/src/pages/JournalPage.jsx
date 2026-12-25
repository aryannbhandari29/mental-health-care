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
  const [notice, setNotice] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  const loadEntries = useCallback(async (searchVal, emotionVal) => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchJournalEntries({
        search: searchVal,
        emotion: emotionVal,
      });
      setEntries(Array.isArray(data?.entries) ? data.entries : []);
    } catch (err) {
      setError(err.message || "Unable to load journal entries.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadEntries(search, emotionFilter);
    }, 200);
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
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!title.trim()) {
      setError("Please enter a title for your journal entry.");
      return;
    }
    if (!content.trim()) {
      setError("Please write your journal entry before saving.");
      return;
    }
    if (!consent) {
      setError("Please give explicit consent before saving your journal entry.");
      return;
    }

    setSubmitting(true);
    try {
      if (editingId) {
        await updateJournalEntry(editingId, {
          consent: true,
          title,
          content,
          emotions,
        });
        setNotice(`Updated journal entry #${editingId}.`);
      } else {
        await createJournalEntry({
          consent: true,
          title,
          content,
          emotions,
        });
        setNotice("Private journal entry saved locally.");
      }
      resetForm();
      await loadEntries(search, emotionFilter);
    } catch (err) {
      setError(err.message || "Unable to save journal entry.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id) {
    setDeletingId(id);
    setError("");
    setNotice("");
    try {
      await deleteJournalEntryById(id);
      if (editingId === id) resetForm();
      setNotice(`Deleted journal entry #${id}.`);
      await loadEntries(search, emotionFilter);
    } catch (err) {
      setError(err.message || "Failed to delete journal entry.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="wellness-page">
      <div className="section-header" style={{ marginBottom: "1rem" }}>
        <span className="eyebrow">
          <Lock size={14} aria-hidden="true" />
          Private Local Journal
        </span>
        <h1>Private Journal</h1>
        <p>
          A quiet, private space for reflections. Journal entries are stored locally
          only with your explicit consent and are never sent to Gemini automatically.
        </p>
      </div>

      <StatusAlert
        variant="info"
        title="Private & Offline from AI"
        message="Your journal entries are saved exclusively to your local SQLite database after you check the consent box. They are never logged and never sent to Google Gemini."
      />

      {notice && <StatusAlert variant="success" message={notice} />}
      {error && <StatusAlert variant="error" title="Could not complete action" message={error} />}

      <form className="card card-elevated" onSubmit={handleSubmit} noValidate>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem", gap: "0.75rem", flexWrap: "wrap" }}>
          <h2 style={{ fontSize: "1.2rem" }}>
            {editingId ? `Edit Journal Entry #${editingId}` : "New Journal Entry"}
          </h2>
          {editingId && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetForm}>
              <X size={14} aria-hidden="true" />
              Cancel Edit
            </button>
          )}
        </div>

        <div className="form-fields">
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
              placeholder="Give this reflection a short title..."
              className="text-input"
              style={{ maxWidth: "100%" }}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="journal-content">
              Entry
            </label>
            <textarea
              id="journal-content"
              rows={5}
              maxLength={10000}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write freely without judgment..."
              className="chat-textarea"
              style={{ minHeight: "130px", maxHeight: "320px" }}
            />
            <span className="field-helper">{content.length} / 10000 characters</span>
          </div>

          <div className="field-group">
            <span className="field-label" id="journal-emotions-label">
              Emotion Tags <span className="field-optional">(Optional)</span>
            </span>
            <EmotionPicker
              selected={emotions}
              onChange={setEmotions}
              labelId="journal-emotions-label"
            />
          </div>

          <div className="field-group">
            <label className="consent-checkbox">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              <span>
                I give explicit consent to {editingId ? "update" : "save"} this private
                journal entry in my local SQLite database.
              </span>
            </label>
          </div>
        </div>

        <div style={{ marginTop: "1rem" }}>
          <button type="submit" className="btn btn-primary" disabled={submitting || !consent}>
            {submitting ? (
              <>
                <Loader2 size={16} className="spinner" aria-hidden="true" />
                Saving...
              </>
            ) : (
              <>
                <ShieldCheck size={16} aria-hidden="true" />
                {editingId ? "Save Changes" : "Save Journal Entry"}
              </>
            )}
          </button>
        </div>
      </form>

      <section className="wellness-section">
        <div className="journal-filters">
          <div className="search-input-wrap">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search titles or content..."
              className="search-input"
              aria-label="Search journal entries"
            />
          </div>
          <select
            value={emotionFilter}
            onChange={(e) => setEmotionFilter(e.target.value)}
            className="select-input"
            style={{ maxWidth: "220px" }}
            aria-label="Filter journal entries by emotion"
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
          <div className="history-list">
            <SkeletonCard lines={3} />
            <SkeletonCard lines={3} />
          </div>
        ) : entries.length === 0 ? (
          <div className="card empty-state">
            <span className="icon-chip" aria-hidden="true" style={{ width: 52, height: 52 }}>
              <BookOpen size={24} />
            </span>
            <h2 style={{ fontSize: "1.25rem" }}>
              {search || emotionFilter ? "No matching journal entries" : "No journal entries yet"}
            </h2>
            <p>
              {search || emotionFilter
                ? "Try clearing your search or emotion filter."
                : "Write a reflection above and check consent when you're ready to save."}
            </p>
          </div>
        ) : (
          <div className="history-list">
            {entries.map((entry) => {
              const isDeleting = deletingId === entry.id;
              const wasEdited = entry.updated_at && entry.updated_at !== entry.created_at;

              return (
                <article key={entry.id} className="card">
                  <div className="history-card-header">
                    <div>
                      <h3 style={{ fontSize: "1.1rem" }}>{entry.title}</h3>
                      <div className="history-meta">
                        <Calendar size={14} aria-hidden="true" />
                        <span>
                          {formatTimestamp(entry.created_at)}
                          {wasEdited ? ` · Edited ${formatTimestamp(entry.updated_at)}` : ""}
                        </span>
                      </div>
                    </div>

                    <div className="history-card-actions">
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
                        loading={isDeleting}
                        itemName={`journal entry #${entry.id}`}
                      />
                    </div>
                  </div>

                  {entry.emotions?.length > 0 && (
                    <div className="tag-row" style={{ marginTop: "0.75rem" }}>
                      {entry.emotions.map((tag) => (
                        <span key={tag} className="badge badge-sage">
                          {EMOTION_LABEL_MAP[tag] || tag}
                        </span>
                      ))}
                    </div>
                  )}

                  <p className="journal-content-text">{entry.content}</p>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
