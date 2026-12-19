import { Counter, VoteEffect } from "../VisualControls";
import { useBlocked } from "../../hooks/useSafety";
import ProfileLink from "../ProfileLink";
import ZoomImage from "../ZoomImage";
import { useEffect, useState } from "react";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";
import CommentForm from "./CommentForm";
import {
  useCreateComment,
  useDeleteComment,
  useReportComment,
  useUpdateComment,
  useVoteComment,
} from "../../hooks/useComments";

const MAX_DEPTH = 5;
const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

function formatRelativeTime(dateInput) {
  const seconds = Math.round((new Date(dateInput) - Date.now()) / 1000);
  const divisions = [
    { amount: 60, name: "second" },
    { amount: 60, name: "minute" },
    { amount: 24, name: "hour" },
    { amount: 7, name: "day" },
    { amount: 4.34524, name: "week" },
    { amount: 12, name: "month" },
    { amount: Number.POSITIVE_INFINITY, name: "year" },
  ];

  let duration = seconds;
  for (const division of divisions) {
    if (Math.abs(duration) < division.amount) {
      return rtf.format(Math.round(duration), division.name);
    }
    duration /= division.amount;
  }
  return "";
}

export default function CommentItem({
  comment,
  postId,
  currentUserId,
  canModerate = false,
  depth = 0,
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [showReplies, setShowReplies] = useState(true);
  const [showAllDepth, setShowAllDepth] = useState(false);
  const [isReplying, setIsReplying] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmModRemove, setConfirmModRemove] = useState(false);
  const [isReporting, setIsReporting] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [highlighted, setHighlighted] = useState(false);

useEffect(() => {
  if (window.location.hash !== `#comment-${comment._id}`) return;
  const el = document.getElementById(`comment-${comment._id}`);
  if (el) {
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlighted(true);
    const t = setTimeout(() => setHighlighted(false), 2500);
    return () => clearTimeout(t);
  }
  return undefined;
}, [comment._id]);

  const [threadRef] = useAutoAnimate();
  const [repliesRef] = useAutoAnimate();

  const createMutation = useCreateComment(postId);
  const updateMutation = useUpdateComment(postId);
  const deleteMutation = useDeleteComment(postId);
  const [pulse, setPulse] = useState(0);
  const voteMutation = useVoteComment(postId);
  const reportMutation = useReportComment();

  const authorId =
    typeof comment.authorId === "object" && comment.authorId !== null
      ? comment.authorId._id
      : comment.authorId;

  const username =
    typeof comment.authorId === "object" && comment.authorId !== null
      ? comment.authorId.username
      : null;

  const isOwner = Boolean(currentUserId && authorId === currentUserId);
  const blocked = useBlocked(authorId);
  const isActive = !blocked && comment.status === "active";

  const hasUpvoted = Boolean(
    currentUserId && comment.upvotes?.includes(currentUserId)
  );
  const hasDownvoted = Boolean(
    currentUserId && comment.downvotes?.includes(currentUserId)
  );

  async function handleReply(body) {
    await createMutation.mutateAsync({ body, parentId: comment._id });
    setIsReplying(false);
    setShowReplies(true);
    toast.success("Reply posted");
  }

  async function handleEdit(body) {
    await updateMutation.mutateAsync({ commentId: comment._id, body });
    setIsEditing(false);
    toast.success("Comment updated");
  }

  async function handleDelete(isModAction = false) {
    await deleteMutation.mutateAsync(comment._id);
    setConfirmDelete(false);
    setConfirmModRemove(false);
    toast.success(
      isModAction ? "Comment removed by moderator" : "Comment deleted"
    );
  }

  function handleVote(targetValue) {
    const isSame =
      (targetValue === 1 && hasUpvoted) ||
      (targetValue === -1 && hasDownvoted);
    if (!isSame && targetValue === 1) setPulse((n) => n + 1);
    voteMutation.mutate({
      commentId: comment._id,
      value: isSame ? 0 : targetValue,
    });
  }

  async function handleShare() {
    const url = `${window.location.origin}${window.location.pathname}#comment-${comment._id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Comment link copied!");
    } catch {
      toast.error("Could not copy link");
    }
  }

  async function handleReportSubmit(e) {
    e.preventDefault();
    if (!reportReason.trim()) return;
    try {
      await reportMutation.mutateAsync({
        commentId: comment._id,
        reason: reportReason.trim(),
      });
      toast.success("Comment reported. Thank you.");
      setReportReason("");
      setIsReporting(false);
    } catch (err) {
      toast.error(
        err?.response?.data?.error?.message || "Could not submit report"
      );
    }
  }

  const replyCount = comment.replies?.length || 0;
  const inactiveLabel = blocked ? "[Blocked user]" :
    comment.status === "removed" ? "[Deleted by mod]" : "[deleted]";

  return (
        <div
      id={`comment-${comment._id}`}
      ref={threadRef}
      className={`${depth > 0 ? "mt-3 border-l-2 border-sand pl-3" : "mt-4"} ${
        highlighted ? "rounded-lg bg-orange-50/70 p-2 transition-colors" : ""
      }`}
    >
      <div className="flex items-center gap-2 text-xs text-muted">
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="font-mono text-gray-400 hover:text-ink"
          title={collapsed ? "Expand thread" : "Collapse thread"}
        >
          {collapsed ? "[+]" : "[-]"}
        </button>
        {isActive && username ? (
          <ProfileLink username={username}
            className="font-semibold text-ink hover:underline"
          >
            u/{username}
          </ProfileLink>
        ) : (
          <span className="font-semibold text-ink">
            {isActive ? "u/user" : inactiveLabel}
          </span>
        )}
        {comment.isEdited && isActive && (
          <span className="italic text-gray-400">(edited)</span>
        )}
        <span>•</span>
        <span title={new Date(comment.createdAt).toLocaleString()}>
          {formatRelativeTime(comment.createdAt)}
        </span>
      </div>

      {!collapsed && (
        <div className="mt-1.5">
          {isEditing ? (
            <CommentForm
              initialValue={comment.body}
              submitLabel="Save"
              onSubmit={handleEdit}
              onCancel={() => setIsEditing(false)}
              isSubmitting={updateMutation.isPending}
            />
          ) : isActive ? (
            <div onDoubleClick={event => {
              if (currentUserId && !hasUpvoted && !voteMutation.isPending && !event.target.closest("a,img,button")) handleVote(1);
            }} className="space-y-1.5 text-sm text-ink [&_a]:text-brand [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-sand [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-muted [&_code]:rounded [&_code]:bg-cream [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-xs [&_del]:line-through [&_em]:italic [&_h1]:text-lg [&_h1]:font-bold [&_h2]:text-base [&_h2]:font-bold [&_h3]:text-sm [&_h3]:font-bold [&_img]:mt-2 [&_img]:max-h-60 [&_img]:rounded-lg [&_img]:border [&_img]:border-sand [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:overflow-x-auto [&_pre]:rounded [&_pre]:bg-cream [&_pre]:p-2 [&_strong]:font-bold [&_ul]:list-disc [&_ul]:pl-5">
              <Markdown components={{ img: ZoomImage }} remarkPlugins={[remarkGfm]}>{comment.body}</Markdown>
            </div>
          ) : (
            <p className="text-sm italic text-gray-400">{inactiveLabel}</p>
          )}

          {isActive && !isEditing && (
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs font-semibold text-muted">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Upvote comment" aria-pressed={hasUpvoted}
                  onClick={() => handleVote(1)}
                  className={`rounded px-1.5 py-0.5 hover:bg-cream ${
                    hasUpvoted ? "text-brand" : ""
                  }`}
                >
                  <VoteEffect pulse={pulse}>▲</VoteEffect>
                </button>
                <span className="min-w-[1.25rem] text-center text-ink">
                  <Counter value={comment.voteScore ?? 0} />
                </span>
                <button
                  type="button"
                  aria-label="Downvote comment" aria-pressed={hasDownvoted}
                  onClick={() => handleVote(-1)}
                  className={`rounded px-1.5 py-0.5 hover:bg-cream ${
                    hasDownvoted ? "text-blue-600" : ""
                  }`}
                >
                  ▼
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsReplying((r) => !r)}
                className="hover:text-ink"
              >
                Reply
              </button>

              <button
                type="button"
                onClick={handleShare}
                className="hover:text-ink"
              >
                Share
              </button>

              {isOwner && !confirmDelete && (
                <>
                  <button
                    type="button"
                    onClick={() => setIsEditing(true)}
                    className="hover:text-ink"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="text-red-600 hover:text-red-800"
                  >
                    Delete
                  </button>
                </>
              )}

              {isOwner && confirmDelete && (
                <span className="flex items-center gap-1.5 rounded bg-red-50 px-2 py-0.5 text-red-700">
                  <span>Delete?</span>
                  <button
                    type="button"
                    onClick={() => handleDelete(false)}
                    disabled={deleteMutation.isPending}
                    className="font-bold underline hover:text-red-900"
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="text-gray-600 hover:text-gray-900"
                  >
                    No
                  </button>
                </span>
              )}

              {canModerate && !isOwner && !confirmModRemove && (
                <button
                  type="button"
                  onClick={() => setConfirmModRemove(true)}
                  className="text-red-600 hover:text-red-800"
                >
                  Remove (Mod)
                </button>
              )}

              {canModerate && !isOwner && confirmModRemove && (
                <span className="flex items-center gap-1.5 rounded bg-red-50 px-2 py-0.5 text-red-700">
                  <span>Remove as mod?</span>
                  <button
                    type="button"
                    onClick={() => handleDelete(true)}
                    disabled={deleteMutation.isPending}
                    className="font-bold underline hover:text-red-900"
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmModRemove(false)}
                    className="text-gray-600 hover:text-gray-900"
                  >
                    No
                  </button>
                </span>
              )}

              {currentUserId && !isOwner && !canModerate && (
                <button
                  type="button"
                  onClick={() => setIsReporting((r) => !r)}
                  className="hover:text-ink"
                >
                  Report
                </button>
              )}

              {replyCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowReplies((s) => !s)}
                  className="text-brand hover:underline"
                >
                  {showReplies
                    ? `Hide replies (${replyCount})`
                    : `View all replies (${replyCount})`}
                </button>
              )}
            </div>
          )}

          {isActive && isReporting && currentUserId && !isOwner && !canModerate && (
            <form
              onSubmit={handleReportSubmit}
              className="mt-2 flex items-center gap-2"
            >
              <input
                type="text"
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Reason for reporting"
                className="flex-1 rounded border border-sand px-2 py-1 text-xs focus:border-brand focus:outline-none"
              />
              <button
                type="submit"
                disabled={reportMutation.isPending}
                className="rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
              >
                Submit
              </button>
              <button
                type="button"
                onClick={() => setIsReporting(false)}
                className="text-xs text-muted hover:text-ink"
              >
                Cancel
              </button>
            </form>
          )}

          {isActive && isReplying && (
            <div className="mt-2">
              <CommentForm
                placeholder="Write a reply..."
                submitLabel="Reply"
                onSubmit={handleReply}
                onCancel={() => setIsReplying(false)}
                isSubmitting={createMutation.isPending}
              />
            </div>
          )}

          {replyCount > 0 && showReplies && (
            <div ref={repliesRef}>
              {depth >= MAX_DEPTH && !showAllDepth ? (
                <button
                  type="button"
                  onClick={() => setShowAllDepth(true)}
                  className="mt-2 text-xs font-semibold text-brand hover:underline"
                >
                  Continue this thread ({replyCount}) →
                </button>
              ) : (
                comment.replies.map((reply) => (
                  <CommentItem
                    key={reply._id}
                    comment={reply}
                    postId={postId}
                    currentUserId={currentUserId}
                    canModerate={canModerate}
                    depth={depth + 1}
                  />
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
