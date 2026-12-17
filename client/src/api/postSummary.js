import api from "./axios";

export async function summarizePost(postId) {
  const { data } = await api.post(`/posts/${postId}/summary`);
  return data;
}
