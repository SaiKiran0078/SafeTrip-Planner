import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import api, { clearOfflineData, tokenStore } from "../api/client.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(tokenStore.get()));

  // On first load, restore the session if a token is stored.
  useEffect(() => {
    if (!tokenStore.get()) return;
    api
      .get("/auth/me")
      .then((res) => setUser(res.data.user))
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false));
  }, []);

  const authenticate = useCallback(async (path, payload) => {
    const res = await api.post(`/auth/${path}`, payload);
    tokenStore.set(res.data.token);
    setUser(res.data.user);
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      login: (email, password) => authenticate("login", { email, password }),
      register: (name, email, password) => authenticate("register", { name, email, password }),
      changePassword: async (currentPassword, newPassword) => {
        const res = await api.put("/auth/password", { currentPassword, newPassword });
        tokenStore.set(res.data.token);
      },
      deleteAccount: async (password) => {
        await api.delete("/auth/me", { data: { password } });
        tokenStore.clear();
        clearOfflineData();
        try {
          Object.keys(localStorage).filter((k) => k.startsWith("safetrip")).forEach((k) => localStorage.removeItem(k));
        } catch { /* private mode */ }
        setUser(null);
      },
      logout: () => {
        tokenStore.clear();
        clearOfflineData();
        setUser(null);
      },
    }),
    [user, loading, authenticate]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
