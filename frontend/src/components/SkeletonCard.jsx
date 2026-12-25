/**
 * Calm loading skeleton primitives for dashboard, history, and page transitions.
 */

export function SkeletonCard({ lines = 3, showHeader = true }) {
  return (
    <div className="card skeleton-card" aria-hidden="true">
      {showHeader && (
        <div className="skeleton-row">
          <div className="skeleton skeleton-chip" />
          <div className="skeleton skeleton-badge" />
        </div>
      )}
      {Array.from({ length: lines }, (_, idx) => (
        <div
          key={idx}
          className={`skeleton skeleton-line${
            idx === 0 ? " short" : idx === lines - 1 ? " medium" : ""
          }`}
        />
      ))}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="page-skeleton" role="status" aria-live="polite" aria-label="Loading page">
      <div className="skeleton skeleton-title" />
      <div className="skeleton skeleton-line medium" />
      <div className="grid-3" style={{ marginTop: "1rem" }}>
        <SkeletonCard lines={3} />
        <SkeletonCard lines={3} />
        <SkeletonCard lines={3} />
      </div>
    </div>
  );
}
