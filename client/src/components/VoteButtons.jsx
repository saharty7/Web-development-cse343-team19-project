import { Counter, VoteEffect } from "./VisualControls";
import { forwardRef, useImperativeHandle, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { castVote } from "../api/votes";
import { useAuth } from "../hooks/useAuth";

function Arrow({ direction, active }) {
  const points =
    direction === "up"
      ? "12,4 20,14 15,14 15,20 9,20 9,14 4,14"
      : "12,20 4,10 9,10 9,4 15,4 15,10 20,10";
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <polygon
        points={points}
        fill={active ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default forwardRef(function VoteButtons({ post, className = "" }, ref) {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const queryClient = useQueryClient();

  // Local copy of the server values, so a click shows instantly.
  // Reset it whenever the post data from the server changes.
  const serverScore = post.score ?? 0;
  const serverVote = post.userVote ?? 0;
  const [seen, setSeen] = useState({ serverScore, serverVote });
  const [pulse, setPulse] = useState(0);
  const [score, setScore] = useState(serverScore);
  const [userVote, setUserVote] = useState(serverVote);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  if (seen.serverScore !== serverScore || seen.serverVote !== serverVote) {
    setSeen({ serverScore, serverVote });
    setScore(serverScore);
    setUserVote(serverVote);
  }

  useImperativeHandle(ref, () => ({
    upvote() {
      if (userVote !== 1 && !isSaving) vote(1);
    },
  }));

  async function vote(direction) {
    if (!isAuthenticated) {
      navigate("/login", { state: { returnTo: pathname + search } });
      return;
    }
    if (isSaving) return;

    // Clicking the arrow you already chose removes your vote.
    const next = userVote === direction ? 0 : direction;
    const previous = { score, userVote };

    if (next === 1) setPulse((n) => n + 1);
    setScore(score - userVote + next);
    setUserVote(next);
    setIsSaving(true);
    setError("");

    try {
      const result = await castVote(post._id, next);
      setScore(result.score);
      setUserVote(result.userVote);
      // Lists and the post page that are not on screen reload next time.
      queryClient.invalidateQueries({
        queryKey: ["feed"],
        refetchType: "none",
      });
      queryClient.invalidateQueries({
        queryKey: ["community-posts"],
        refetchType: "none",
      });
      queryClient.invalidateQueries({
        queryKey: ["profile-votes"],
        refetchType: "none",
      });
      queryClient.invalidateQueries({
        queryKey: ["post", post._id],
        refetchType: "none",
      });
    } catch (err) {
      setScore(previous.score);
      setUserVote(previous.userVote);
      if (err.response?.status !== 401) {
        setError(
          err.response?.data?.error?.message || "Could not save your vote."
        );
      }
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div
      className={`flex w-10 shrink-0 flex-col items-center gap-0.5 ${className}`}
    >
      <button
        type="button"
        onClick={() => vote(1)}
        aria-label="Upvote"
        aria-pressed={userVote === 1}
        className={`rounded-md p-1 hover:bg-cream ${
          userVote === 1 ? "text-brand" : "text-muted hover:text-brand"
        }`}
      >
        <VoteEffect pulse={pulse}><Arrow direction="up" active={userVote === 1} /></VoteEffect>
      </button>
      <p
        className={`text-sm font-bold ${
          userVote === 1
            ? "text-brand"
            : userVote === -1
              ? "text-indigo-600"
              : "text-ink"
        }`}
        title="Score"
        aria-live="polite"
      >
        <Counter value={score} />
      </p>
      <button
        type="button"
        onClick={() => vote(-1)}
        aria-label="Downvote"
        aria-pressed={userVote === -1}
        className={`rounded-md p-1 hover:bg-cream ${
          userVote === -1
            ? "text-indigo-600"
            : "text-muted hover:text-indigo-600"
        }`}
      >
        <Arrow direction="down" active={userVote === -1} />
      </button>
      {error && (
        <p role="alert" className="mt-1 text-center text-[10px] text-red-700">
          {error}
        </p>
      )}
    </div>
  );
});
