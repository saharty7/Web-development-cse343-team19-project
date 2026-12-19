import ZoomImage from "../ZoomImage";
import { useConfirm } from "../../hooks/useConfirm";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  dismissCommentReport,
  getCommentReports,
} from "../../api/communities";
import { deleteComment } from "../../api/comments";

export default function CommentReportsPanel({ communityName }) {
  const ask = useConfirm();
  const queryClient = useQueryClient();
  const queryKey = ["comment-reports", communityName];

  const reportsQuery = useQuery({
    queryKey,
    queryFn: () => getCommentReports(communityName),
    refetchInterval: 30000,
  });

  const dismissMutation = useMutation({
    mutationFn: dismissCommentReport,
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });

  const removeMutation = useMutation({
    mutationFn: deleteComment,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      queryClient.invalidateQueries({
        queryKey: ["community-posts", communityName],
      });
      queryClient.invalidateQueries({ queryKey: ["comments"] });
    },
  });

  return (
    <section
      className="mt-4 border-t border-orange-200 pt-3"
      data-gallery=""
      aria-label="Comment reports"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-ink">
            Comment reports
          </h3>

          {!reportsQuery.isPending && !reportsQuery.isError && (
            <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">
              {reportsQuery.data?.length ?? 0}
            </span>
          )}
        </div>

        <button
          type="button"
          className="text-xs font-semibold text-brand hover:underline"
          onClick={() => reportsQuery.refetch()}
        >
          Refresh
        </button>
      </div>

      {reportsQuery.isPending && (
        <p className="mt-2 text-xs text-muted">Loading reports…</p>
      )}

      {reportsQuery.isError && (
        <p role="alert" className="mt-2 text-xs text-red-700">
          Could not load reports. Try Refresh.
        </p>
      )}

      {reportsQuery.isSuccess && reportsQuery.data.length === 0 && (
        <p className="mt-2 text-xs text-muted">No open reports.</p>
      )}

      <div className="mt-2 space-y-2">
        {reportsQuery.data?.map((report) => (
          <article
            key={report.reportId}
            className="rounded-xl border border-orange-200 bg-white p-3"
          >
            <p className="text-xs font-semibold text-ink">
              {report.postTitle} · u/{report.commentAuthor}
            </p>

            <div className="mt-1 break-words text-xs text-ink [&_a]:text-brand [&_a]:underline [&_img]:mt-2 [&_img]:max-h-60 [&_img]:max-w-full [&_img]:rounded-lg">
              <Markdown components={{ img: ZoomImage }} remarkPlugins={[remarkGfm]}>{report.body}</Markdown>
            </div>

            <p className="mt-1 text-xs text-muted">
              Reported by u/{report.reporter}: {report.reason}
            </p>

            <div className="mt-2 flex gap-2">
              <button
                type="button"
                disabled={removeMutation.isPending}
                className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                onClick={() => {
                  ask("Remove this comment?", "Remove", () => removeMutation.mutate(report.commentId));
                }}
              >
                Remove comment
              </button>

              <button
                type="button"
                disabled={dismissMutation.isPending}
                className="rounded-full bg-cream px-2.5 py-1 text-xs font-semibold text-ink hover:bg-sand/60 disabled:opacity-50"
                onClick={() =>
                  dismissMutation.mutate({
                    name: communityName,
                    commentId: report.commentId,
                    reportId: report.reportId,
                  })
                }
              >
                Dismiss
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
