export default function SummaryLoader() {
  return (
    <div role="status" aria-live="polite" className="panel-soft mt-4 flex items-center gap-3 p-4">
      <span aria-hidden="true" className="h-8 w-8 animate-pulse rounded-full bg-brand/70" />
      <div>
        <p className="text-sm font-semibold">Distilling key points...</p>
        <p className="mt-1 text-xs text-muted">Reading the post and generating a concise summary.</p>
      </div>
    </div>
  );
}
