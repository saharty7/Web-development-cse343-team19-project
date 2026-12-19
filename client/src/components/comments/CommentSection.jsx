import Skeleton from "../Skeleton";
import { useMemo, useState } from "react";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import { toast } from "sonner";
import CommentForm from "./CommentForm";
import CommentItem from "./CommentItem";
import { useComments, useCreateComment } from "../../hooks/useComments";

export default function CommentSection({
  postId,
  currentUserId,
  canModerate = false,
}) {
  const [sortBy, setSortBy] = useState("top");
  const { data: comments = [], isLoading, isError, error } = useComments(postId);
  const createMutation = useCreateComment(postId);
  const [listRef] = useAutoAnimate();

  const sortedComments = useMemo(() => {
    const copy = [...comments];
    if (sortBy === "top") {
      return copy.sort((a, b) => (b.voteScore ?? 0) - (a.voteScore ?? 0));
    }
    if (sortBy === "new") {
      return copy.sort(
        (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
      );
    }
    return copy.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  }, [comments, sortBy]);

  async function handleAddComment(body) {
    await createMutation.mutateAsync({ body, parentId: null });
    toast.success("Comment posted");
  }

  return (
    <section className="panel mt-6 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-ink">Comments</h2>
        <fieldset className="inline-flex rounded-full bg-sand/50 p-1">
          <legend className="sr-only">Sort comments</legend>
          {["top", "new", "old"].map((order) => (
            <label key={order} className="cursor-pointer">
              <input
                type="radio"
                name="comment-sort"
                className="peer sr-only"
                checked={sortBy === order}
                onChange={() => setSortBy(order)}
              />
              <span className="block rounded-full px-3 py-1.5 text-xs font-semibold capitalize text-muted hover:text-ink peer-checked:bg-white peer-checked:!text-brand peer-checked:shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-brand motion-safe:transition-colors">
                {order}
              </span>
            </label>
          ))}
        </fieldset>
      </div>

      {currentUserId ? (
        <CommentForm
          onSubmit={handleAddComment}
          isSubmitting={createMutation.isPending}
        />
      ) : (
        <p className="rounded-md bg-cream p-3 text-sm text-muted">
          Log in to leave a comment, reply, vote, or report.
        </p>
      )}

      {isLoading && <Skeleton compact label="Loading comments" />}

      {isError && (
        <p className="mt-4 text-sm text-red-600">
          {error?.response?.data?.error?.message || "Failed to load comments."}
        </p>
      )}

      {!isLoading && !isError && sortedComments.length === 0 && (
        <p className="mt-4 text-sm text-muted">
          No comments yet. Be the first to comment!
        </p>
      )}

      <div ref={listRef} className="mt-2 divide-y divide-sand">
        {sortedComments.map((comment) => (
          <CommentItem
            key={comment._id}
            comment={comment}
            postId={postId}
            currentUserId={currentUserId}
            canModerate={canModerate}
          />
        ))}
      </div>
    </section>
  );
}
