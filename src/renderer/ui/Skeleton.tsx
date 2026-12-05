// Loading placeholder rows in the hover tone (017). The list carries the loading name; `status` is what is announced,
// null when a live region around the rows already says it.
export function SkeletonRows({ count, label, status = 'Loading…' }: { count: number; label: string; status?: string | null }) {
  return (
    <>
      {status !== null ? (
        <span role="status" className="visually-hidden">
          {status}
        </span>
      ) : null}
      <ul aria-busy="true" aria-label={label} className="skeleton-list">
        {Array.from({ length: count }, (_, i) => (
          <li key={i} className="skeleton-row" />
        ))}
      </ul>
    </>
  );
}
