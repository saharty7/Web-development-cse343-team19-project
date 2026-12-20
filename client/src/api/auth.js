import api from "./axios";

export async function login(credentials) {
  return (await api.post("/auth/login", credentials, { skipAuth: true })).data;
}

export async function register(details) {
  return (await api.post("/auth/register", details, { skipAuth: true })).data;
}

export async function requestPasswordReset(email) {
  return (await api.post("/auth/forgot-password", { email }, { skipAuth: true })).data;
}

export async function resetPassword(values) {
  return (await api.post("/auth/reset-password", values, { skipAuth: true })).data;
}

export async function resendVerification(email, signedIn = false) {
  return (await api.post("/auth/resend-verification", { email }, { skipAuth: !signedIn })).data;
}

export async function verifyEmail(token) {
  return (await api.post("/auth/verify-email", { token }, { skipAuth: true })).data;
}

export async function changePassword(values) {
  return (await api.post("/auth/change-password", values)).data;
}

export async function getCurrentUser() {
  return (await api.get("/auth/me")).data.user;
}
