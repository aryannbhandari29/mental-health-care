/**
 * Calm loading skeleton primitives for dashboard, history, and page transitions.
 */

export function SkeletonCard({ lines = 3, showHeader = true }) {
  return (
    <div className="skeleton-card" aria-hidden="true">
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
    <div className="card page-stack" role="status" aria-live="polite" aria-label="Loading page">
      <div className="skeleton skeleton-title" />
      <div className="skeleton skeleton-line medium" />
      <div className="stats-grid" style={{ marginTop: "0.5rem" }}>
        <SkeletonCard lines={2} showHeader={false} />
        <SkeletonCard lines={2} showHeader={false} />
        <SkeletonCard lines={2} showHeader={false} />
        <SkeletonCard lines={2} showHeader={false} />
      </div>
    </div>
  );
}
