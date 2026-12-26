import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import api, { getToken, setToken } from "../api/client.js";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!getToken());

  useEffect(() => {
    if (!getToken()) return;
    api.get("/api/auth/me").then((r) => setUser(r.data)).catch(() => setToken(null)).finally(() => setLoading(false));
  }, []);

  const authenticate = useCallback(async (path, body) => {
    const { data } = await api.post(path, body);
    setToken(data.access_token);
    setUser(data.user);
    return data.user;
  }, []);

  const value = useMemo(() => ({
    user, loading, setUser,
    login: (email, password) => authenticate("/api/auth/login", { email, password }),
    register: (email, password, full_name) => authenticate("/api/auth/register", { email, password, full_name }),
    logout: () => { setToken(null); setUser(null); },
  }), [user, loading, authenticate]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
