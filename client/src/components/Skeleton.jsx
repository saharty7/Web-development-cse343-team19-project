export default function Skeleton({
  label,
  count = 3,
  compact = false,
  profile = false,
}) {
  return (
    <div role="status" className="space-y-3 motion-safe:animate-pulse">
      <span className="sr-only">{label}</span>
      {profile && (
        <div className="mb-8 h-28 rounded-xl bg-cream p-4">
          <div className="mt-12 h-20 w-20 rounded-full border-4 border-white bg-sand" />
        </div>
      )}
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className={compact ? "flex gap-3 py-2" : "panel flex gap-3 p-4"}
        >
          <div className="h-9 w-9 shrink-0 rounded-full bg-sand/60" />
          <div className="flex-1 space-y-3">
            <div className="h-3 w-28 max-w-full rounded-full bg-sand/60" />
            <div
              className={`h-3 rounded-full bg-sand/50 ${index % 2 ? "w-1/2" : "w-4/5"}`}
            />
            {!compact && <div className="h-3 w-2/3 rounded-full bg-sand/50" />}
          </div>
        </div>
      ))}
    </div>
  );
}
