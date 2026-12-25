import { useEffect } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export default function NotificationToast({ toast, onDismiss }) {
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => onDismiss?.(), 3600);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const Icon =
    toast.variant === "success"
      ? CheckCircle2
      : toast.variant === "error"
      ? AlertCircle
      : Info;

  return (
    <div className={`toast-banner ${toast.variant || "info"}`} role="status" aria-live="polite">
      <Icon size={17} aria-hidden="true" />
      <span style={{ flex: 1 }}>{toast.message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        style={{ background: "transparent", border: "none", color: "inherit", cursor: "pointer", padding: 2 }}
      >
        <X size={15} />
      </button>
    </div>
  );
}
