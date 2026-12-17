import api from "./axios";

// value: 1 = upvote, -1 = downvote, 0 = remove my vote.
export async function castVote(postId, value) {
  const response = await api.put(`/posts/${encodeURIComponent(postId)}/vote`, {
    value,
  });
  return response.data;
}
