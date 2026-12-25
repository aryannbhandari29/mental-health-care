import { AlertCircle, CheckCircle2, Info } from "lucide-react";

const ICON_MAP = {
  error: AlertCircle,
  success: CheckCircle2,
  info: Info,
  warm: Info,
};

export default function StatusAlert({ variant = "info", title, message, children }) {
  const Icon = ICON_MAP[variant] || Info;
  return (
    <div className={`alert alert-${variant}`} role={variant === "error" ? "alert" : "status"}>
      <Icon size={19} aria-hidden="true" />
      <div className="alert-content">
        {title && <span className="alert-title">{title}</span>}
        {message && <span>{message}</span>}
        {children}
      </div>
    </div>
  );
}
