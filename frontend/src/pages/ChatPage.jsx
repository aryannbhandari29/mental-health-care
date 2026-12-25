import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Bot,
  Globe,
  Lock,
  LogOut,
  MessageCircleHeart,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";
import {
  deleteAllMyData,
  fetchAiPrivacy,
  fetchChatStatus,
  fetchCurrentStudent,
  getAuthToken,
  loginStudent,
  logoutStudent,
  registerStudent,
  sendChatMessage,
  setAuthToken,
  updateAiPrivacy,
} from "../services/api";
import ConfirmDeleteButton from "../components/ConfirmDeleteButton";
import Modal from "../components/Modal";
import NotificationToast from "../components/NotificationToast";
import PageHeader from "../components/PageHeader";
import SafetySupportCard from "../components/SafetySupportCard";
import StatusAlert from "../components/StatusAlert";

const MAX_MESSAGE_LENGTH = 2000;

const SUGGESTED_PROMPTS = [
  "I'm feeling overwhelmed today. Can we break things down gently?",
  "Why am I having trouble focusing on my studies lately?",
  "Guide me through a short calming breathing exercise.",
  "Share 3 reflective journaling prompts for stress relief.",
];

const LOCATION_OPTIONS = [
  { value: "", label: "International" },
  { value: "india", label: "India" },
  { value: "us", label: "United States" },
  { value: "canada", label: "Canada" },
  { value: "uk", label: "United Kingdom" },
];

const CATEGORY_LABELS = {
  phq9: "PHQ-9",
  gad7: "GAD-7",
  workplace: "Workplace Survey",
  moods: "Mood History",
  journal: "Journal",
};

export default function ChatPage() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [location, setLocation] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);

  const [chatStatus, setChatStatus] = useState({ checked: false, configured: false });
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [prefs, setPrefs] = useState({
    share_phq9: true,
    share_gad7: true,
    share_workplace: true,
    share_moods: true,
    share_journal: false,
    journal_consent_at: null,
  });
  const [counts, setCounts] = useState({
    phq9: 0,
    gad7: 0,
    workplace: 0,
    moods: 0,
    journal: 0,
    breathing: 0,
  });
  const [journalConsentTick, setJournalConsentTick] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefError, setPrefError] = useState("");
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);

  const [student, setStudent] = useState(null);
  const [authMode, setAuthMode] = useState("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authName, setAuthName] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  const endRef = useRef(null);
  const inputRef = useRef(null);

  const loadContextState = useCallback(async () => {
    try {
      const [statusData, privacyData, meData] = await Promise.all([
        fetchChatStatus(),
        fetchAiPrivacy(),
        fetchCurrentStudent(),
      ]);
      setChatStatus({ checked: true, configured: Boolean(statusData?.configured) });
      if (privacyData?.preferences) setPrefs(privacyData.preferences);
      if (privacyData?.counts) setCounts(privacyData.counts);
      if (meData?.student) setStudent(meData.student);
    } catch {
      setChatStatus((prev) => ({ ...prev, checked: true }));
    }
  }, []);

  useEffect(() => {
    loadContextState();
  }, [loadContextState]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const totalSaved =
    counts.phq9 +
    counts.gad7 +
    counts.workplace +
    counts.moods +
    counts.journal +
    counts.breathing;

  async function handleTogglePref(key, nextValue) {
    setPrefError("");
    if (key === "share_journal" && nextValue && !journalConsentTick) {
      setPrefError(
        "Please check the journal privacy consent box below before sharing journal entries with AI Support."
      );
      return;
    }
    setSavingPrefs(true);
    try {
      const payload = { [key]: nextValue };
      if (key === "share_journal" && nextValue) {
        payload.journal_consent = true;
      }
      const data = await updateAiPrivacy(payload);
      if (data?.preferences) setPrefs(data.preferences);
      if (data?.counts) setCounts(data.counts);
      if (key === "share_journal" && !nextValue) {
        setJournalConsentTick(false);
      }
      setToast({
        variant: "success",
        message: "AI sharing preferences updated.",
      });
    } catch (err) {
      setPrefError(err.message || "Could not update AI privacy preferences.");
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handleDeleteAll() {
    setDeletingAll(true);
    setPrefError("");
    try {
      await deleteAllMyData();
      setConfirmDeleteAll(false);
      setJournalConsentTick(false);
      setToast({
        variant: "success",
        message: "All your saved records have been permanently deleted.",
      });
      await loadContextState();
    } catch (err) {
      setPrefError(err.message || "Could not delete saved records.");
    } finally {
      setDeletingAll(false);
    }
  }

  async function handleAuthSubmit(event) {
    event.preventDefault();
    setPrefError("");
    setAuthBusy(true);
    try {
      const res =
        authMode === "register"
          ? await registerStudent({
              email: authEmail,
              displayName: authName,
              password: authPassword,
            })
          : await loginStudent({ email: authEmail, password: authPassword });
      setAuthToken(res.token);
      setAuthPassword("");
      setMessages([]);
      setToast({
        variant: "success",
        message: `Signed in as ${res.student.display_name}.`,
      });
      await loadContextState();
    } catch (err) {
      setPrefError(err.message || "Authentication failed.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    try {
      if (getAuthToken()) await logoutStudent();
    } catch {
      // Clear local session regardless
    }
    setAuthToken(null);
    setMessages([]);
    setToast({ variant: "success", message: "Signed out to local mode." });
    await loadContextState();
  }

  async function handleSend(textOverride) {
    const trimmed = (textOverride !== undefined ? textOverride : input).trim();
    if (!trimmed || sending) return;
    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      setError(`Please keep messages under ${MAX_MESSAGE_LENGTH} characters.`);
      return;
    }

    setError("");
    const userMsg = {
      id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: "user",
      content: trimmed,
    };

    const historyPayload = messages
      .filter((m) => m.role === "user" || m.role === "assistant")
      .slice(-20)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setSending(true);

    try {
      const data = await sendChatMessage({
        message: trimmed,
        history: historyPayload,
        location,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          role: "assistant",
          content: data.reply,
          safetyFlagged: Boolean(data.safety_flagged),
          safetyResources: Array.isArray(data.safety_resources)
            ? data.safety_resources
            : [],
          contextUsed: Array.isArray(data.context_used) ? data.context_used : [],
          suggestedAssessments: Array.isArray(data.suggested_assessments)
            ? data.suggested_assessments
            : [],
        },
      ]);
    } catch (err) {
      setError(err.message || "Unable to get a response right now. Please try again.");
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }

  function handleKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  }

  function handleClear() {
    setMessages([]);
    setInput("");
    setError("");
    inputRef.current?.focus();
  }

  const sharedSummary = [
    prefs.share_phq9 && "PHQ-9",
    prefs.share_gad7 && "GAD-7",
    prefs.share_workplace && "Workplace Survey",
    prefs.share_moods && "Mood History",
    prefs.share_journal && "Journal",
  ].filter(Boolean);

  return (
    <section className="card page-stack">
      <PageHeader
        title="AI Mental Health Support"
        description="A personalized wellness companion that can use your available check-ins and mood patterns to give more relevant support."
        actions={
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setPrefError("");
                loadContextState();
                setPrivacyOpen(true);
              }}
            >
              <Lock size={14} aria-hidden="true" />
              Personalization &amp; Privacy
            </button>
            {chatStatus.checked && (
              <span className={`badge ${chatStatus.configured ? "badge-success" : "badge-warning"}`}>
                {chatStatus.configured ? "Assistant Ready" : "Setup Needed"}
              </span>
            )}
          </div>
        }
      />

      <div className="alert alert-info" role="note" style={{ padding: "0.7rem 1rem" }}>
        <Sparkles size={16} aria-hidden="true" />
        <div className="alert-content" style={{ fontSize: "0.87rem" }}>
          <span>
            Your AI companion can use your completed assessments and mood history to provide
            more relevant support.{" "}
            {sharedSummary.length > 0 ? (
              <>
                Sharing: <strong>{sharedSummary.join(", ")}</strong>.
              </>
            ) : (
              <strong>Personalization is currently paused.</strong>
            )}{" "}
            Journal entries are never shared without your explicit consent.
          </span>
        </div>
      </div>

      {chatStatus.checked && !chatStatus.configured && (
        <StatusAlert
          variant="warm"
          title="AI assistant is not connected yet"
          message="Configure your Gemini API key in the backend environment for live replies. Crisis safety guidance remains active immediately."
        />
      )}

      <div className="chat-shell">
        <div className="chat-header-bar">
          <div className="chat-region">
            <Globe size={15} aria-hidden="true" />
            <label htmlFor="chat-region-select">Support region</label>
            <select
              id="chat-region-select"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            >
              {LOCATION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <ConfirmDeleteButton
            onConfirm={handleClear}
            disabled={messages.length === 0 && !error}
            label="Clear Chat"
            confirmLabel="Confirm Clear"
            itemName="this conversation"
          />
        </div>

        <div className="chat-stream" role="log" aria-live="polite">
          {messages.length === 0 ? (
            <div className="chat-welcome">
              <span className="icon-chip" style={{ width: 48, height: 48, borderRadius: 16 }} aria-hidden="true">
                <MessageCircleHeart size={24} />
              </span>
              <h3 style={{ fontSize: "1.2rem" }}>How are you feeling today?</h3>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.93rem" }}>
                {student?.authenticated
                  ? `Welcome back, ${student.display_name}. `
                  : ""}
                Share what's on your mind or pick a prompt below. Conversations are not saved automatically.
              </p>
              <div className="starter-grid">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className="starter-btn"
                    onClick={() => handleSend(prompt)}
                    disabled={sending}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div key={msg.id} className={`chat-msg ${isUser ? "user" : "assistant"}`}>
                  <div className={`chat-avatar ${isUser ? "user" : "assistant"}`} aria-hidden="true">
                    {isUser ? <User size={15} /> : <Bot size={15} />}
                  </div>
                  <div className="chat-bubble-col">
                    <div
                      className={`chat-bubble ${isUser ? "user" : "assistant"}${
                        msg.safetyFlagged ? " safety" : ""
                      }`}
                    >
                      <p className="chat-text">{msg.content}</p>
                    </div>
                    {!isUser && (
                      <span className="chat-submeta">
                        {msg.safetyFlagged
                          ? "Safety support guidance · Not an emergency service"
                          : msg.contextUsed?.length > 0
                          ? `AI response · Context used: ${msg.contextUsed
                              .map((k) => CATEGORY_LABELS[k] || k)
                              .join(", ")}`
                          : "AI-generated wellness response"}
                      </span>
                    )}
                    {!isUser && msg.suggestedAssessments?.length > 0 && (
                      <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                        {msg.suggestedAssessments.map((rec) => (
                          <Link
                            key={rec.type}
                            to={rec.route}
                            className="btn btn-secondary btn-sm"
                          >
                            Optional {rec.name} Check-in
                            <ArrowRight size={13} aria-hidden="true" />
                          </Link>
                        ))}
                      </div>
                    )}
                    {msg.safetyFlagged && (
                      <SafetySupportCard
                        urgent
                        resources={msg.safetyResources}
                        message="Please consider reaching out right away to one of these free, confidential support options or your local emergency services."
                      />
                    )}
                  </div>
                </div>
              );
            })
          )}

          {sending && (
            <div className="chat-msg assistant" role="status" aria-label="Assistant is responding">
              <div className="chat-avatar assistant" aria-hidden="true"><Bot size={15} /></div>
              <div className="chat-bubble assistant typing-bubble">
                <span className="typing-dot" />
                <span className="typing-dot" />
                <span className="typing-dot" />
              </div>
            </div>
          )}

          <div ref={endRef} />
        </div>

        {error && (
          <div style={{ padding: "0 1.1rem 0.65rem" }}>
            <StatusAlert variant="error" message={error} />
          </div>
        )}

        <form
          className="chat-composer"
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
        >
          <div className="chat-input-row">
            <textarea
              ref={inputRef}
              rows={1}
              maxLength={MAX_MESSAGE_LENGTH}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type your message... (Enter to send)"
              className="chat-textarea"
              aria-label="Message to AI Support"
              disabled={sending}
            />
            <button
              type="submit"
              className="btn btn-success"
              disabled={!input.trim() || sending}
              aria-label="Send message"
            >
              <Send size={16} aria-hidden="true" />
              Send
            </button>
          </div>
          <span className="field-helper">
            {input.length}/{MAX_MESSAGE_LENGTH} · Not a medical diagnosis or emergency service
          </span>
        </form>
      </div>

      <Modal
        open={privacyOpen}
        title="AI Personalization & Privacy"
        onClose={() => {
          if (!deletingAll) {
            setConfirmDeleteAll(false);
            setPrivacyOpen(false);
          }
        }}
        actions={
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setConfirmDeleteAll(false);
              setPrivacyOpen(false);
            }}
          >
            Done
          </button>
        }
      >
        <div className="form-stack" style={{ gap: "0.9rem" }}>
          <p className="field-helper" style={{ fontSize: "0.87rem", color: "var(--text-secondary)" }}>
            Choose which of your saved wellness categories AI Support may reference when
            generating replies via Gemini. Only summaries of enabled categories for your
            account are sent.
          </p>

          {prefError && <StatusAlert variant="error" message={prefError} />}

          <div>
            {[
              { key: "share_phq9", label: "PHQ-9 Assessment", count: counts.phq9 },
              { key: "share_gad7", label: "GAD-7 Assessment", count: counts.gad7 },
              { key: "share_workplace", label: "Workplace Survey", count: counts.workplace },
              { key: "share_moods", label: "Mood History", count: counts.moods },
            ].map((item) => (
              <div key={item.key} className="setting-row" style={{ padding: "0.62rem 0" }}>
                <div className="setting-copy">
                  <strong>{item.label}</strong>
                  <span>{item.count > 0 ? `${item.count} saved` : "No saved records yet"}</span>
                </div>
                <label className="consent-checkbox" style={{ gap: "0.4rem", fontSize: "0.84rem" }}>
                  <input
                    type="checkbox"
                    checked={Boolean(prefs[item.key])}
                    disabled={savingPrefs}
                    onChange={(e) => handleTogglePref(item.key, e.target.checked)}
                  />
                  <span>{prefs[item.key] ? "Shared" : "Off"}</span>
                </label>
              </div>
            ))}
          </div>

          <div className="consent-box" style={{ gap: "0.55rem", padding: "0.85rem 1rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
              <div>
                <strong style={{ fontSize: "0.91rem" }}>Private Journal</strong>
                <span className="field-helper" style={{ display: "block" }}>
                  {counts.journal > 0 ? `${counts.journal} saved` : "No saved entries yet"} · Off by default
                </span>
              </div>
              <label className="consent-checkbox" style={{ gap: "0.4rem", fontSize: "0.84rem" }}>
                <input
                  type="checkbox"
                  checked={Boolean(prefs.share_journal)}
                  disabled={savingPrefs}
                  onChange={(e) => handleTogglePref("share_journal", e.target.checked)}
                />
                <span>{prefs.share_journal ? "Shared" : "Off"}</span>
              </label>
            </div>
            {!prefs.share_journal && (
              <label className="consent-checkbox" style={{ fontSize: "0.82rem" }}>
                <input
                  type="checkbox"
                  checked={journalConsentTick}
                  onChange={(e) => setJournalConsentTick(e.target.checked)}
                />
                <span>
                  I explicitly consent to sending excerpts from my recent journal entries
                  to the external Gemini AI service solely to personalize my support replies.
                </span>
              </label>
            )}
          </div>

          {/* Account section for multi-student isolation */}
          <div className="card-inner" style={{ padding: "0.85rem 1rem" }}>
            {student?.authenticated ? (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
                <div>
                  <strong style={{ fontSize: "0.9rem" }}>{student.display_name}</strong>
                  <span className="field-helper" style={{ display: "block" }}>
                    {student.email} · Isolated account
                  </span>
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
                  <LogOut size={13} aria-hidden="true" />
                  Sign Out
                </button>
              </div>
            ) : (
              <form className="form-stack" style={{ gap: "0.55rem" }} onSubmit={handleAuthSubmit}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong style={{ fontSize: "0.88rem" }}>Student Account (Optional)</strong>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: "0.2rem 0.55rem", fontSize: "0.78rem" }}
                    onClick={() => setAuthMode(authMode === "login" ? "register" : "login")}
                  >
                    {authMode === "login" ? "Create account" : "Sign in instead"}
                  </button>
                </div>
                {authMode === "register" && (
                  <input
                    type="text"
                    placeholder="Display name"
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    className="text-input"
                    style={{ padding: "0.5rem 0.75rem", fontSize: "0.86rem" }}
                    required
                  />
                )}
                <input
                  type="email"
                  placeholder="Email address"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  className="text-input"
                  style={{ padding: "0.5rem 0.75rem", fontSize: "0.86rem" }}
                  required
                />
                <input
                  type="password"
                  placeholder="Password (min 8 chars)"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  className="text-input"
                  style={{ padding: "0.5rem 0.75rem", fontSize: "0.86rem" }}
                  required
                />
                <button type="submit" className="btn btn-primary btn-sm" disabled={authBusy}>
                  <ShieldCheck size={14} aria-hidden="true" />
                  {authMode === "register" ? "Register & Sign In" : "Sign In"}
                </button>
              </form>
            )}
          </div>

          {/* User Data Deletion (preserved after removing Settings) */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.6rem", flexWrap: "wrap", paddingTop: "0.35rem", borderTop: "1px solid var(--border)" }}>
            <span className="field-helper">{totalSaved} saved record(s) under this profile.</span>
            {confirmDeleteAll ? (
              <div className="confirm-inline">
                <button type="button" className="btn btn-danger btn-sm" disabled={deletingAll} onClick={handleDeleteAll}>
                  {deletingAll ? "Deleting..." : "Confirm Delete All"}
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmDeleteAll(false)}>
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-danger-outline btn-sm"
                disabled={totalSaved === 0}
                onClick={() => setConfirmDeleteAll(true)}
              >
                <Trash2 size={13} aria-hidden="true" />
                Delete All My Records
              </button>
            )}
          </div>
        </div>
      </Modal>

      <NotificationToast toast={toast} onDismiss={() => setToast(null)} />
    </section>
  );
}
