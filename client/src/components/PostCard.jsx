import { Counter } from "./VisualControls";
import { useBlocked } from "../hooks/useSafety";
import ProfileLink from "./ProfileLink";
import { useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { joinCommunity } from "../api/communities";
import { useAuth } from "../hooks/useAuth";
import PostMedia from "./PostMedia";
import SaveButton from "./SaveButton";
import ShareButton from "./ShareButton";
import VoteButtons from "./VoteButtons";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

function JoinButton({ communityName }) {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: () => joinCommunity(communityName),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["feed"] });
      queryClient.invalidateQueries({ queryKey: ["communities-list"] });
      queryClient.invalidateQueries({
        queryKey: ["community", communityName],
      });
    },
  });

  function handleClick() {
    if (!isAuthenticated) {
      navigate("/login", { state: { returnTo: pathname } });
      return;
    }
    mutation.mutate();
  }

  return (
    <button
      type="button"
      disabled={mutation.isPending}
      onClick={handleClick}
      className="rounded-full bg-brand px-3 py-1 text-xs font-bold text-white hover:opacity-90 disabled:opacity-60"
    >
      {mutation.isPending ? "Joining…" : "Join"}
    </button>
  );
}

export default function PostCard({ post }) {
  const votes = useRef(null);
  const timer = useRef(null);
  const navigate = useNavigate();
  useEffect(() => () => clearTimeout(timer.current), [post._id]);

  function openPost(event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !event.detail) return;
    event.preventDefault();
    clearTimeout(timer.current);
    if (event.detail === 1) timer.current = setTimeout(() => navigate("/posts/" + post._id), 310);
  }

  if (useBlocked(post.author?._id)) return null;
  const authorName = post.author?.username ?? "[deleted]";

  return (
    <article onDoubleClick={event => {
      if (!event.target.closest("button, a:not([data-vote-area]), input")) votes.current?.upvote();
    }} className="post-card panel flex gap-3 p-4 transition-colors hover:border-muted/50 sm:p-5">
      <VoteButtons ref={votes} post={post} />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              to={`/r/${encodeURIComponent(post.community.name)}`}
              className="font-bold text-ink hover:underline"
            >
              r/{post.community.name}
            </Link>
            <span aria-hidden="true">·</span>
            {post.author ? (
              <ProfileLink username={authorName} className="hover:underline">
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
          {post.isMember === false && (
            <JoinButton communityName={post.community.name} />
          )}
        </div>

        <Link data-vote-area="" onClick={openPost} title="Open post · Double-click to upvote" to={`/posts/${post._id}`} className="mt-2 block">
          <h2 className="break-words text-lg font-bold text-ink hover:text-brand">
            {post.title}
          </h2>
          {post.body && (
            <p className="mt-1.5 line-clamp-4 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink/90">
              {post.body}
            </p>
          )}
        </Link>

        <PostMedia media={post.media} title={post.title} />

        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-semibold text-muted">
          <Link
            to={`/posts/${post._id}`}
            className="rounded-full bg-cream px-3 py-1 hover:bg-sand/60"
          >
            <Counter value={post.commentCount ?? 0} /> comments
          </Link>
          <ShareButton postId={post._id} />
          <SaveButton post={post} />
        </div>
      </div>
    </article>
  );
}