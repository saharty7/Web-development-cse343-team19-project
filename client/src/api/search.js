import api from "./axios";

// type: "communities", "users", or undefined to search both.
export async function searchAll(q, type, signal) {
  const response = await api.get("/search", {
    params: { q, type },
    signal,
  });
  return response.data;
}
