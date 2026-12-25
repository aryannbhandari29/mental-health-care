import { useEffect, useRef, useState } from "react";
import {
  Bot,
  Globe,
  MessageCircleHeart,
  Send,
  User,
} from "lucide-react";
import { fetchChatStatus, sendChatMessage } from "../services/api";
import ConfirmDeleteButton from "../components/ConfirmDeleteButton";
import PageHeader from "../components/PageHeader";
import SafetySupportCard from "../components/SafetySupportCard";
import StatusAlert from "../components/StatusAlert";

const MAX_MESSAGE_LENGTH = 2000;

const SUGGESTED_PROMPTS = [
  "I'm feeling overwhelmed today. Can we break things down gently?",
  "Guide me through a short calming breathing exercise.",
  "Share 3 reflective journaling prompts for stress relief.",
  "What grounding technique helps when my mind is racing?",
];

const LOCATION_OPTIONS = [
  { value: "", label: "International" },
  { value: "india", label: "India" },
  { value: "us", label: "United States" },
  { value: "canada", label: "Canada" },
  { value: "uk", label: "United Kingdom" },
];

export default function ChatPage() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [location, setLocation] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [chatStatus, setChatStatus] = useState({
    checked: false,
    configured: false,
  });

  const endRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    let active = true;
    fetchChatStatus()
      .then((data) => {
        if (!active) return;
        setChatStatus({ checked: true, configured: Boolean(data?.configured) });
      })
      .catch(() => {
        if (!active) return;
        setChatStatus({ checked: true, configured: false });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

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
        },
      ]);
    } catch (err) {
      setError(
        err.message || "Unable to get a response right now. Please try again."
      );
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

  return (
    <div className="page-stack">
      <PageHeader
        title="AI Support"
        description="A calm, supportive space to talk through stress, emotions, and everyday coping strategies. Responses are AI-generated and not a substitute for professional care."
        actions={
          chatStatus.checked && (
            <span className={`badge ${chatStatus.configured ? "badge-mint" : "badge-peach"}`}>
              {chatStatus.configured ? "Assistant Ready" : "Setup Needed"}
            </span>
          )
        }
      />

      {chatStatus.checked && !chatStatus.configured && (
        <StatusAlert
          variant="warm"
          title="AI assistant is not connected yet"
          message="Live replies require configuring your Gemini API key in the backend environment. Crisis safety guidance remains active immediately."
        />
      )}

      <section className="card chat-shell">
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
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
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
              <span className="icon-chip lg" aria-hidden="true">
                <MessageCircleHeart size={26} />
              </span>
              <h2 style={{ fontSize: "1.25rem" }}>How are you feeling today?</h2>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.92rem" }}>
                Share whatever is on your mind or choose a starter below. This
                conversation stays only in your current session.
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
                          : "AI-generated wellness response"}
                      </span>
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
              <div className="chat-avatar assistant" aria-hidden="true">
                <Bot size={15} />
              </div>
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
          <div style={{ padding: "0 1.25rem 0.65rem", background: "var(--surface)" }}>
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
              placeholder="Write a message... (Enter to send, Shift+Enter for new line)"
              className="chat-textarea"
              aria-label="Message to AI Support"
              disabled={sending}
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!input.trim() || sending}
              aria-label="Send message"
            >
              <Send size={16} aria-hidden="true" />
              Send
            </button>
          </div>
          <span className="field-helper">
            {input.length}/{MAX_MESSAGE_LENGTH} · Not for emergencies or clinical diagnosis · Journals &amp; assessments are never shared here
          </span>
        </form>
      </section>
    </div>
  );
}
