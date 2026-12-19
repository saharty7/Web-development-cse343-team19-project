import api from "./axios";

const communityPath = (name) => `/communities/${encodeURIComponent(name)}`;

export async function listCommunities(signal) {
  const response = await api.get("/communities", { signal });
  return response.data.communities;
}

export async function createCommunity({
  name,
  description,
  iconUrl,
  bannerUrl,
}) {
  const response = await api.post("/communities", {
    name,
    description,
    iconUrl,
    bannerUrl,
  });
  return response.data.community;
}

export async function getCommunity(name, signal) {
  const response = await api.get(communityPath(name), { signal });
  return response.data.community;
}

export async function updateCommunity(name, fields) {
  const response = await api.patch(communityPath(name), fields);
  return response.data.community;
}

export async function joinCommunity(name) {
  const response = await api.post(`${communityPath(name)}/join`);
  return response.data;
}

export async function leaveCommunity(name) {
  const response = await api.delete(`${communityPath(name)}/join`);
  return response.data;
}

export function markCommunityViewed(name, through) {
  return api.put(`${communityPath(name)}/viewed`, { through });
}

export async function getCommunityPosts(
  name,
  { sort = "new", cursor } = {},
  signal
) {
  try {
    const response = await api.get(`${communityPath(name)}/posts`, {
      params: { sort, cursor },
      signal,
    });
    const data = response.data || {};
    return {
      available: true,
      readThrough: data.readThrough,
      items: data.items ?? data.posts ?? [],
      nextCursor: data.nextCursor ?? null,
    };
  } catch (error) {
    if (
      error.response?.status === 404 &&
      error.response?.data?.error?.code === "NOT_FOUND"
    ) {
      return { available: false, items: [], nextCursor: null };
    }
    throw error;
  }
}

export async function removePostAsModerator(postId) {
  const response = await api.delete(`/posts/${encodeURIComponent(postId)}`);
  return response.data;
}

export async function getCommentReports(name) {
  const response = await api.get(
    `${communityPath(name)}/comment-reports`
  );
  return response.data.reports;
}

export async function dismissCommentReport({
  name,
  commentId,
  reportId,
}) {
  const response = await api.delete(
    `${communityPath(name)}/comment-reports/${commentId}/${reportId}`
  );
  return response.data;
}
