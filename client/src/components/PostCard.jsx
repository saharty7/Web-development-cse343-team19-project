import { Link } from "react-router-dom";
import VoteButtons from "./VoteButtons";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

export default function PostCard({ post }) {
  const authorName = post.author?.username ?? "[deleted]";

  return (
    <article className="panel flex gap-3 p-4 transition-colors hover:border-muted/50 sm:p-5">
      <VoteButtons post={post} />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
          <Link
            to={`/r/${encodeURIComponent(post.community.name)}`}
            className="font-bold text-ink hover:underline"
          >
            r/{post.community.name}
          </Link>
          <span aria-hidden="true">·</span>
          {post.author ? (
            <Link
              to={`/user/${encodeURIComponent(authorName)}`}
              className="hover:underline"
            >
              u/{authorName}
            </Link>
          ) : (
            <span>{authorName}</span>
          )}
          <span aria-hidden="true">·</span>
          <time dateTime={post.createdAt}>
            {dateFormat.format(new Date(post.createdAt))}
          </time>
          {post.editedAt && <span>(edited)</span>}
        </div>

        <Link to={`/posts/${post._id}`} className="mt-2 block">
          <h2 className="break-words text-lg font-bold text-ink hover:text-brand">
            {post.title}
          </h2>
          {post.body && (
            <p className="mt-1.5 line-clamp-4 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink/90">
              {post.body}
            </p>
          )}
        </Link>

        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-semibold text-muted">
          <Link
            to={`/posts/${post._id}`}
            className="rounded-full bg-cream px-3 py-1 hover:bg-sand/60"
          >
            {post.commentCount ?? 0} comments
          </Link>
        </div>
      </div>
    </article>
  );
}
