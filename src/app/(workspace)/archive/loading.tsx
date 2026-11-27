export default function ArchiveLoading() {
  return (
    <div className="space-y-6">
      <div className="space-y-2 border-b border-border/60 pb-5">
        <div className="h-3 w-24 animate-pulse rounded bg-secondary" />
        <div className="h-8 w-52 animate-pulse rounded bg-secondary" />
        <div className="h-3 w-80 animate-pulse rounded bg-secondary/70" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="h-44 animate-pulse rounded-lg border border-border/50 bg-card/50"
          />
        ))}
      </div>
    </div>
  );
}
