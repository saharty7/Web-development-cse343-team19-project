import api from "./axios";

const postPath = (id) => `/posts/${encodeURIComponent(id)}`;

export async function createPost(communityName, { title, body, file }) {
  const url = `/communities/${encodeURIComponent(communityName)}/posts`;
  if (file) {
    const formData = new FormData();
    formData.append("title", title);
    formData.append("body", body ?? "");
    formData.append("media", file);
    const response = await api.post(url, formData);
    return response.data.post;
  }

  const response = await api.post(url, { title, body });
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