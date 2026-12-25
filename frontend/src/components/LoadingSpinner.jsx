import { Loader2 } from "lucide-react";

export default function LoadingSpinner({ label = "Loading..." }) {
  return (
    <div className="loading-box" role="status" aria-live="polite">
      <Loader2 size={20} className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
