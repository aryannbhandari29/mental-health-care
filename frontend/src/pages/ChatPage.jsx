import { useEffect, useRef, useState } from "react";
import {
  Bot,
  Globe,
  Lock,
  MessageCircleHeart,
  Send,
  Sparkles,
  User,
} from "lucide-react";
import { fetchChatStatus, sendChatMessage } from "../services/api";
import DisclaimerBanner from "../components/DisclaimerBanner";
import SafetySupportCard from "../components/SafetySupportCard";
import StatusAlert from "../components/StatusAlert";
import ConfirmDeleteButton from "../components/ConfirmDeleteButton";

const MAX_MESSAGE_LENGTH = 2000;

const SUGGESTED_PROMPTS = [
  "I've been feeling overwhelmed with work lately. Can we talk through a simple plan?",
  "Guide me through a short breathing exercise to calm down.",
  "Give me 3 gentle journaling prompts for processing stress.",
  "How can I wind down when my mind keeps racing at night?",
  "I feel anxious about an upcoming deadline. What grounding technique can I try?",
];

const LOCATION_OPTIONS = [
  { value: "", label: "International / Prefer not to say" },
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
    model: "",
  });

  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    let active = true;
    fetchChatStatus()
      .then((data) => {
        if (!active) return;
        setChatStatus({
          checked: true,
          configured: Boolean(data?.configured),
          model: data?.model || "",
        });
      })
      .catch(() => {
        if (!active) return;
        setChatStatus({ checked: true, configured: false, model: "" });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  async function handleSend(textOverride) {
    const raw = textOverride !== undefined ? textOverride : input;
    const trimmed = raw.trim();
    if (!trimmed || sending) return;
    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      setError(`Message must be at most ${MAX_MESSAGE_LENGTH} characters.`);
      return;
    }

    setError("");
    const userMessage = {
      id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: "user",
      content: trimmed,
    };

    // Send only current-session chat messages (never PHQ-9/GAD-7 or survey data).
    const historyPayload = messages
      .filter((m) => m.role === "user" || m.role === "assistant")
      .slice(-20)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setSending(true);

    try {
      const data = await sendChatMessage({
        message: trimmed,
        history: historyPayload,
        location,
      });

      const assistantMessage = {
        id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: "assistant",
        content: data.reply,
        model: data.model || null,
        aiGenerated: Boolean(data.ai_generated),
        safetyFlagged: Boolean(data.safety_flagged),
        safetyResources: Array.isArray(data.safety_resources)
          ? data.safety_resources
          : [],
        source: data.source || "gemini",
      };
      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err) {
      // Remove optimistic user message or keep it? Keep it visible with clear error alert so user doesn't lose text.
      setError(
        err.message || "Unable to reach the AI chatbot right now. Please try again."
      );
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  }

  function handleKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  }

  function handleClearChat() {
    setMessages([]);
    setError("");
    setInput("");
    textareaRef.current?.focus();
  }

  return (
    <div className="chat-page">
      <div className="chat-top-header">
        <div className="section-header" style={{ marginBottom: 0 }}>
          <span className="eyebrow">
            <Sparkles size={14} aria-hidden="true" />
            AI Wellness Companion · Session-Only
          </span>
          <h1>Wellness Chat</h1>
          <p>
            Talk through stress, anxiety, emotions, coping strategies, breathing
            exercises, or journaling prompts. Powered by Google Gemini via our Flask
            backend.
          </p>
        </div>

        <div className="chat-status-group">
          <span className="badge badge-warm">
            <Lock size={13} aria-hidden="true" />
            Not Saved Automatically
          </span>
          {chatStatus.checked && (
            <span
              className={`badge ${
                chatStatus.configured ? "badge-sage" : "badge-slate"
              }`}
            >
              {chatStatus.configured
                ? `Gemini Ready (${chatStatus.model})`
                : "API Key Not Configured"}
            </span>
          )}
        </div>
      </div>

      <DisclaimerBanner title="AI-Generated Responses — Not a Therapist, Doctor, or Emergency Service">
        Responses are generated by an AI model (Google Gemini), not a human
        clinician. This chatbot does <strong>not</strong> diagnose conditions,
        prescribe medication, or handle emergencies. Your PHQ-9, GAD-7, and workplace
        assessment records are never sent to Gemini, and chats are cleared when you
        refresh or click Clear Chat.
      </DisclaimerBanner>

      {chatStatus.checked && !chatStatus.configured && (
        <StatusAlert
          variant="info"
          title="Gemini API key not configured on backend"
          message="To enable live AI replies, set GEMINI_API_KEY in backend/.env and restart the Flask server. Safety-support detection and crisis resources remain active right away."
        />
      )}

      <div className="card card-elevated chat-container">
        <div className="chat-toolbar">
          <div className="chat-location-control">
            <Globe size={15} aria-hidden="true" />
            <label htmlFor="chat-location">Crisis resource region:</label>
            <select
              id="chat-location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="chat-location-select"
            >
              {LOCATION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <ConfirmDeleteButton
            onConfirm={handleClearChat}
            disabled={messages.length === 0 && !error}
            label="Clear Chat"
            confirmLabel="Confirm Clear"
            itemName="the current chat session"
          />
        </div>

        <div className="chat-messages" role="log" aria-live="polite">
          {messages.length === 0 ? (
            <div className="chat-empty">
              <span className="icon-chip" style={{ width: 52, height: 52 }} aria-hidden="true">
                <MessageCircleHeart size={25} />
              </span>
              <h2 style={{ fontSize: "1.25rem" }}>Start a calm conversation</h2>
              <p style={{ color: "var(--text-secondary)", maxWidth: "52ch", fontSize: "0.93rem" }}>
                Choose a suggested prompt below or write whatever is on your mind.
                This chat stays private to your current browser session.
              </p>
              <div className="prompt-chips">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className="prompt-chip"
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
                <div key={msg.id} className={`chat-row ${isUser ? "user" : "assistant"}`}>
                  <div className={`chat-avatar ${isUser ? "user" : "assistant"}`} aria-hidden="true">
                    {isUser ? <User size={16} /> : <Bot size={16} />}
                  </div>
                  <div className="chat-bubble-wrap">
                    <div
                      className={`chat-bubble ${isUser ? "user" : "assistant"}${
                        msg.safetyFlagged ? " safety" : ""
                      }`}
                    >
                      <p className="chat-text">{msg.content}</p>
                      {!isUser && (
                        <div className="chat-meta">
                          {msg.safetyFlagged
                            ? "Immediate safety support response · Not an emergency service"
                            : `AI-generated response${msg.model ? ` · ${msg.model}` : ""}`}
                        </div>
                      )}
                    </div>
                    {msg.safetyFlagged && (
                      <div style={{ marginTop: "0.75rem" }}>
                        <SafetySupportCard
                          urgent
                          resources={msg.safetyResources}
                          message="Please consider connecting right away with one of these free, confidential support options or your local emergency service."
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {sending && (
            <div className="chat-row assistant" role="status" aria-label="AI is typing">
              <div className="chat-avatar assistant" aria-hidden="true">
                <Bot size={16} />
              </div>
              <div className="chat-bubble assistant typing-bubble">
                <span className="typing-dot" />
                <span className="typing-dot" />
                <span className="typing-dot" />
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {error && (
          <div style={{ padding: "0 1.25rem 0.75rem" }}>
            <StatusAlert variant="error" title="Message could not be completed" message={error} />
          </div>
        )}

        <form
          className="chat-composer"
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
        >
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            maxLength={MAX_MESSAGE_LENGTH}
            placeholder="Share what's on your mind... (Enter to send, Shift+Enter for new line)"
            className="chat-textarea"
            aria-label="Chat message"
            disabled={sending}
          />
          <div className="chat-composer-footer">
            <span className="field-helper">
              {input.length} / {MAX_MESSAGE_LENGTH} · Do not share personal contact details
            </span>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={!input.trim() || sending}
            >
              <Send size={15} aria-hidden="true" />
              Send
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
