import { Counter, ReadingProgress } from "../components/VisualControls";
import ProfileLink from "../components/ProfileLink";
import { useConfirm } from "../hooks/useConfirm";
import { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { deletePost, getPost, updatePost } from "../api/posts";
import CommentSection from "../components/comments/CommentSection";
import { useAuth } from "../hooks/useAuth";
import { useSummarizePost } from "../hooks/useSummarizePost";
import SummarizeButton from "../components/ai/SummarizeButton";
import SummaryLoader from "../components/ai/SummaryLoader";
import SummaryCard from "../components/ai/SummaryCard";
import VoteButtons from "../components/VoteButtons";
import ShareButton from "../components/ShareButton";
import SaveButton from "../components/SaveButton";
import PostMedia from "../components/PostMedia";

const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

function PostSkeleton() {
  return (
    <div className="panel animate-pulse space-y-3 p-5">
      <div className="h-4 w-40 rounded bg-cream" />
      <div className="h-7 w-3/4 rounded bg-cream" />
      <div className="h-24 rounded bg-cream" />
    </div>
  );
}

export default function PostPage() {
  const ask = useConfirm();
  const article = useRef(null);
  const votes = useRef(null);
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [actionError, setActionError] = useState("");
  const summarizeMutation = useSummarizePost(id);

  const postQuery = useQuery({
    queryKey: ["post", id],
    queryFn: ({ signal }) => getPost(id, signal),
    retry: (failureCount, error) =>
      error.response?.status === 401 && failureCount < 1,
  });

  const updateMutation = useMutation({
    mutationFn: (body) => updatePost(id, { body }),
    onSuccess: (updated) => {
      summarizeMutation.reset();
      queryClient.setQueryData(["post", id], updated);
      queryClient.invalidateQueries({
        queryKey: ["community-posts", updated.community.name],
      });
      queryClient.invalidateQueries({ queryKey: ["feed"] });
      setIsEditing(false);
    },
    onError: (err) => {
      setActionError(
        err.response?.data?.error?.message || "Could not save your changes."
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deletePost(id),
    onSuccess: (_data, { name, byAuthor }) => {
      summarizeMutation.reset();
      queryClient.invalidateQueries({ queryKey: ["community-posts", name] });
      queryClient.invalidateQueries({ queryKey: ["feed"] });
      navigate(`/r/${encodeURIComponent(name)}`, {
        state: { notice: byAuthor ? "Post deleted." : "Post removed." },
      });
    },
    onError: (err) => {
      setActionError(
        err.response?.data?.error?.message || "Could not delete the post."
      );
    },
  });

  if (postQuery.isPending) {
    return <PostSkeleton />;
  }

  if (postQuery.isError) {
    const notFound = postQuery.error?.response?.status === 404;
    return (
      <div className="activity-state panel">
        <h1 className="page-heading">
          {notFound ? "Post not found" : "Post unavailable"}
        </h1>
        <p className="mt-2 max-w-md text-sm text-muted">
          {notFound
            ? "This post doesn't exist or was removed."
            : "We couldn't load this post right now."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          {notFound ? (
            <Link className="button-primary" to="/">
              Go home
            </Link>
          ) : (
            <button
              type="button"
              className="button-secondary"
              onClick={() => postQuery.refetch()}
            >
              Retry
            </button>
          )}
        </div>
      </div>
    );
  }

  const post = postQuery.data;
  const authorName = post.author?.username ?? "[deleted]";
  const canDelete = post.isAuthor || post.isModerator;

  function startEditing() {
    setActionError("");
    setDraft(post.body);
    setIsEditing(true);
  }

  function handleDelete() {
    const message = post.isAuthor
      ? "Delete this post?"
      : "Remove this post as community moderator?";
    ask(message, post.isAuthor ? "Delete" : "Remove", () => {
      setActionError("");
      deleteMutation.mutate({
        name: post.community.name,
        byAuthor: post.isAuthor,
      });
    });
  }

  return (
    <>
      {!isEditing && <ReadingProgress article={article} />}
      <article ref={article} onDoubleClick={event => {
        if (!isEditing && !event.target.closest("button,a,input,textarea,summary,[role=button]")) votes.current?.upvote();
      }} className="post-card panel flex gap-3 p-4 sm:p-5">
        <VoteButtons ref={votes} post={post} />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
            <Link
              to={`/r/${encodeURIComponent(post.community.name)}`}
              className="font-bold text-ink hover:underline"
            >
              r/{post.community.name}
            </Link>
            <span aria-hidden="true">·</span>
            <span>Posted by</span>
            {post.author ? (
              <ProfileLink username={authorName}
                className="hover:underline"
              >
                u/{authorName}
              </ProfileLink>
            ) : (
              <span>{authorName}</span>
            )}
            <span aria-hidden="true">·</span>
            <time dateTime={post.createdAt}>
              {dateFormat.format(new Date(post.createdAt))}
            </time>
            {post.editedAt && <span>(edited)</span>}
          </div>

          <h1 className="mt-2 break-words text-xl font-bold text-ink sm:text-2xl">
            {post.title}
          </h1>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            {user ? (
              <SummarizeButton
                onClick={() => summarizeMutation.mutate()}
                isLoading={summarizeMutation.isPending}
                hasSummary={Boolean(
                  summarizeMutation.data?.summary?.text || post.summary?.text
                )}
              />
            ) : (
              <Link className="button-secondary" to="/login">
                Log in to summarize
              </Link>
            )}
          </div>
          {summarizeMutation.isPending && <SummaryLoader />}
          {summarizeMutation.error && (
            <p role="alert" className="notice-error mt-3">
              {summarizeMutation.error.response?.data?.error?.message ||
                "Could not generate a summary right now."}
            </p>
          )}
          <SummaryCard
            summary={summarizeMutation.data?.summary || post.summary}
            cached={Boolean(
              summarizeMutation.data?.cached ?? post.summary?.text
            )}
          />
        <PostMedia media={post.media} title={post.title} />
          {actionError && (
            <p role="alert" className="notice-error mt-3">
              {actionError}
            </p>
          )}

          {isEditing ? (
            <div className="mt-3">
              <textarea
                rows={8}
                aria-label="Edit post text"
                className="w-full rounded-xl border border-sand bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                maxLength={40000}
              />
              <div className="mt-3 flex justify-end gap-2">
                <button
                  type="button"
                  className="button-secondary"
                  disabled={updateMutation.isPending}
                  onClick={() => setIsEditing(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="button-primary"
                  disabled={updateMutation.isPending}
                  onClick={() => updateMutation.mutate(draft)}
                >
                  {updateMutation.isPending ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          ) : (
            post.body && (
              <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink/90">
                {post.body}
              </p>
            )
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs font-semibold text-muted">
            <span className="rounded-full bg-cream px-3 py-1">
              <Counter value={post.commentCount ?? 0} /> comments
            </span>
            <ShareButton postId={post._id} />
            <SaveButton post={post} />
            {post.isAuthor && !isEditing && (
              <button
                type="button"
                className="rounded-full bg-cream px-3 py-1 text-ink hover:bg-sand/60"
                onClick={startEditing}
              >
                Edit
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={handleDelete}
                className="rounded-full border border-red-200 bg-red-50 px-3 py-1 text-red-800 hover:bg-red-100 disabled:opacity-60"
              >
                {deleteMutation.isPending
                  ? "Deleting…"
                  : post.isAuthor
                    ? "Delete"
                    : "Remove (Mod)"}
              </button>
            )}
          </div>
        </div>
      </article>

      <CommentSection
        postId={post._id}
        currentUserId={user?._id}
        canModerate={Boolean(post.isModerator)}
      />
    </>
  );
}
