import { useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { summarizePost } from "../api/postSummary";

export function useSummarizePost(postId) {
  const mutation = useMutation({
    mutationFn: () => summarizePost(postId),
  });
  const { reset } = mutation;

  useEffect(() => {
    reset();
  }, [reset, postId]);

  return mutation;
}
