export default function EmptyState({ icon: Icon, title, description, actions, tone = "" }) {
  return (
    <div className="card empty-state">
      {Icon && (
        <span className={`icon-chip lg${tone ? ` ${tone}` : ""}`} aria-hidden="true">
          <Icon size={24} />
        </span>
      )}
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      {actions && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.65rem", justifyContent: "center", marginTop: "0.3rem" }}>
          {actions}
        </div>
      )}
    </div>
  );
}
