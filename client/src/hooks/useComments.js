import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createComment,
  deleteComment,
  fetchComments,
  reportComment,
  updateComment,
  voteComment,
} from "../api/comments";

export function buildCommentTree(comments = []) {
  const map = new Map();
  const roots = [];

  for (const comment of comments) {
    map.set(comment._id, { ...comment, replies: [] });
  }

  for (const comment of map.values()) {
    if (comment.parentId && map.has(comment.parentId)) {
      map.get(comment.parentId).replies.push(comment);
    } else {
      roots.push(comment);
    }
  }

  return roots;
}

export function useComments(postId) {
  return useQuery({
    queryKey: ["comments", postId],
    queryFn: () => fetchComments(postId),
    select: buildCommentTree,
    enabled: Boolean(postId),
  });
}

function refreshCommentCounts(queryClient, postId) {
  for (const queryKey of [["comments", postId], ["post", postId], ["feed"], ["community-posts"], ["rewards"]]) {
    queryClient.invalidateQueries({ queryKey });
  }
}

export function useCreateComment(postId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => createComment({ postId, ...payload }),
    onSuccess: () => {
      refreshCommentCounts(queryClient, postId);
    },
  });
}

export function useUpdateComment(postId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateComment,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["comments", postId] });
    },
  });
}

export function useDeleteComment(postId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteComment,
    onSuccess: () => {
      refreshCommentCounts(queryClient, postId);
    },
  });
}

export function useVoteComment(postId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: voteComment,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["comments", postId] });
    },
  });
}

export function useReportComment() {
  return useMutation({
    mutationFn: reportComment,
  });
}
