import api from "./axios";

const postPath = (id) => `/posts/${encodeURIComponent(id)}`;

export async function createPost(communityName, { title, body }) {
  const response = await api.post(
    `/communities/${encodeURIComponent(communityName)}/posts`,
    { title, body }
  );
  return response.data.post;
}

export async function getPost(id, signal) {
  const response = await api.get(postPath(id), { signal });
  return response.data.post;
}

export async function updatePost(id, { body }) {
  const response = await api.patch(postPath(id), { body });
  return response.data.post;
}

export async function deletePost(id) {
  const response = await api.delete(postPath(id));
  return response.data;
}

export async function getFeed({ sort = "new", cursor } = {}, signal) {
  const response = await api.get("/feed", {
    params: { sort, cursor },
    signal,
  });
  return {
    items: response.data.items ?? [],
    nextCursor: response.data.nextCursor ?? null,
  };
}
export async function savePost(id) {
  const response = await api.put(`/posts/${encodeURIComponent(id)}/save`);
  return response.data;
}

export async function unsavePost(id) {
  const response = await api.delete(`/posts/${encodeURIComponent(id)}/save`);
  return response.data;
}
