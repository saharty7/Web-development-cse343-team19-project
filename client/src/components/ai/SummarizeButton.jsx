export default function SummarizeButton({
  onClick,
  isLoading,
  hasSummary,
  disabled,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || isLoading}
      aria-busy={isLoading}
      className="summarize-glow-btn inline-flex min-h-10 items-center gap-2 rounded-full border border-brand/30 bg-brand/10 px-4 py-2 text-sm font-semibold text-brand transition-all duration-300 hover:border-brand/50 hover:bg-brand/15 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span aria-hidden="true" className="text-base leading-none">
        ✦
      </span>
      <span>
        {isLoading
          ? "Summarizing..."
          : hasSummary
            ? "AI Summary"
            : "Summarize"}
      </span>
    </button>
  );
}
