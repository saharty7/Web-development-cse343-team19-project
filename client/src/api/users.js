import api from "./axios";

const profilePath = (username) => `/users/${encodeURIComponent(username)}`;

export async function getProfile(username, signal) {
  return (await api.get(profilePath(username), { signal, skipAuth: true })).data
    .user;
}

export async function getActivity(username, tab, cursor, signal) {
  const path = `${profilePath(username)}/${tab}`;
  return (await api.get(path, { params: { cursor }, signal, skipAuth: true }))
    .data;
}

// Posts the signed-in user upvoted or downvoted (direction: "up" or "down").
export async function getVotedPosts(direction, cursor, signal) {
  const response = await api.get("/users/me/votes", {
    params: { direction, cursor },
    signal,
  });
  return {
    items: response.data.items ?? [],
    nextCursor: response.data.nextCursor ?? null,
  };
}

// Posts the signed-in user saved, newest save first.
export async function getSavedPosts(cursor, signal) {
  const response = await api.get("/users/me/saved", {
    params: { cursor },
    signal,
  });
  return {
    items: response.data.items ?? [],
    nextCursor: response.data.nextCursor ?? null,
  };
}

export async function updateProfile(fields) {
  return (await api.patch("/users/me", fields)).data.user;
}