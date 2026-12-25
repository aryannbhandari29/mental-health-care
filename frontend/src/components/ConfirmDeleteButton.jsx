import { useEffect, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";

/**
 * Reusable accessible two-step confirmation control for destructive actions.
 * Pressing Escape cancels confirmation.
 */
export default function ConfirmDeleteButton({
  onConfirm,
  disabled = false,
  loading = false,
  label = "Delete",
  confirmLabel = "Confirm Delete",
  itemName = "this item",
}) {
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!confirming) return undefined;
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setConfirming(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [confirming]);

  async function handleConfirm() {
    await onConfirm();
    setConfirming(false);
  }

  if (confirming) {
    return (
      <div className="confirm-inline" role="group" aria-label={`Confirm deleting ${itemName}`}>
        <button
          type="button"
          className="btn btn-danger btn-sm"
          onClick={handleConfirm}
          disabled={loading || disabled}
        >
          {loading ? (
            <Loader2 size={14} className="spinner" aria-hidden="true" />
          ) : (
            confirmLabel
          )}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setConfirming(false)}
          disabled={loading}
        >
          Cancel
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      className="btn btn-danger-outline btn-sm"
      onClick={() => setConfirming(true)}
      disabled={disabled || loading}
      aria-label={`${label} ${itemName}`}
    >
      <Trash2 size={14} aria-hidden="true" />
      {label}
    </button>
  );
}
