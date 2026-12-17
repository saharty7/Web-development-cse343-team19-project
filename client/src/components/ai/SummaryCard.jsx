export default function SummaryCard({ summary, cached }) {
  if (!summary?.text) return null;
  const lines = summary.text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const generatedTime = summary.generatedAt
    ? new Date(summary.generatedAt).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : null;

  return (
    <section aria-label="AI Post Summary" className="panel-soft mt-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="text-brand">✦</span>
          <h2 className="text-sm font-bold tracking-tight">AI Summary</h2>
          {cached && <span className="rounded-full bg-cream px-2 py-0.5 text-[11px] font-medium text-muted">Cached</span>}
        </div>
        {generatedTime && <span className="text-xs text-muted">{generatedTime}</span>}
      </div>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed">
        {lines.map((line, index) => <li key={`${index}-${line.slice(0, 16)}`}>{line.replace(/^[-•]\s*/, "")}</li>)}
      </ul>
    </section>
  );
}
