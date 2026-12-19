import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AuthContext } from "../hooks/useAuth";
import * as auth from "../api/auth";
import { getToken, onSessionExpired, setToken } from "../api/session";
import { updateProfile } from "../api/users";

const guest = {
  token: null,
  user: null,
  isLoading: false,
  restoreError: false,
};

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState(() => ({
    ...guest,
    token: getToken(),
    isLoading: Boolean(getToken()),
  }));
  const restoration = useRef(null);

  const clearSessionData = useCallback(() => {
    queryClient.removeQueries({
      predicate: (query) => query.meta?.public !== true,
    });
    queryClient.getMutationCache().clear();
  }, [queryClient]);

  const logout = useCallback(() => {
    setToken(null);
    clearSessionData();
    setSession(guest);
  }, [clearSessionData]);

  const restoreSession = useCallback(() => {
    const token = getToken();
    if (!token || restoration.current?.token === token) return;
    const request = { token };
    restoration.current = request;
    setSession({ ...guest, token, isLoading: true });

    auth
      .getCurrentUser()
      .then(
        (user) => {
          if (getToken() === token) setSession({ ...guest, token, user });
        },
        () => {
          if (getToken() === token)
            setSession({ ...guest, token, restoreError: true });
        }
      )
      .finally(() => {
        if (restoration.current === request) restoration.current = null;
      });
  }, []);

  useEffect(() => {
    const unsubscribe = onSessionExpired(logout);
    restoreSession();
    return unsubscribe;
  }, [logout, restoreSession]);

  async function authenticate(request, values) {
    const nextSession = await request(values);
    clearSessionData();
    setToken(nextSession.token);
    setSession({ ...guest, ...nextSession });
  }

  async function saveProfile(fields) {
    const token = getToken();
    const user = await updateProfile(fields);
    if (getToken() === token) {
      setSession((current) => ({ ...current, user }));
      queryClient.setQueryData(["profile", user.username], (previous) => ({
        ...previous,
        _id: user._id,
        username: user.username,
        bio: user.bio,
        avatarUrl: user.avatarUrl,
        createdAt: user.createdAt,
      }));
      queryClient.invalidateQueries({
        queryKey: ["profile", user.username],
        exact: true,
      });
    }
  }

  const value = {
    ...session,
    isAuthenticated: Boolean(session.user),
    login: (values) => authenticate(auth.login, values),
    register: auth.register,
    logout,
    restoreSession,
    saveProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
