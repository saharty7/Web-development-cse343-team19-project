import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { savePost, unsavePost } from "../api/posts";
import { useAuth } from "../hooks/useAuth";

export default function SaveButton({ post }) {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const queryClient = useQueryClient();

  // Local copy of the server value, so a click shows instantly.
  const serverSaved = Boolean(post.isSaved);
  const [seen, setSeen] = useState(serverSaved);
  const [saved, setSaved] = useState(serverSaved);
  if (seen !== serverSaved) {
    setSeen(serverSaved);
    setSaved(serverSaved);
  }

  const mutation = useMutation({
    mutationFn: (next) => (next ? savePost(post._id) : unsavePost(post._id)),
    onMutate: (next) => setSaved(next),
    onError: (_err, next) => setSaved(!next),
    onSuccess: () => {
      // Lists that are not on screen reload next time.
      for (const queryKey of [
        ["feed"],
        ["community-posts"],
        ["post", post._id],
      ]) {
        queryClient.invalidateQueries({ queryKey, refetchType: "none" });
      }
      queryClient.invalidateQueries({ queryKey: ["profile-saved"] });
      queryClient.invalidateQueries({ queryKey: ["profile-votes"] });
    },
  });

  function handleClick() {
    if (!isAuthenticated) {
      navigate("/login", { state: { returnTo: pathname + search } });
      return;
    }
    mutation.mutate(!saved);
  }

  return (
    <button
      type="button"
      aria-pressed={saved}
      disabled={mutation.isPending}
      onClick={handleClick}
      className="rounded-full bg-cream px-3 py-1 text-ink hover:bg-sand/60 disabled:opacity-60"
    >
      {saved ? "Saved" : "Save"}
    </button>
  );
}
