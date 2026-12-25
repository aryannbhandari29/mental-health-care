export default function PageHeader({ title, description, actions, badge }) {
  return (
    <header className="page-header">
      <div className="page-header-copy">
        {badge && <div style={{ marginBottom: "0.2rem" }}>{badge}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="page-header-actions">{actions}</div>}
    </header>
  );
}
