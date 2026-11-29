import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { api, getToken, setToken } from "./api.js";

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);
export const HOME = { employee: "/my-onboarding", manager: "/dashboard", admin: "/dashboard" };

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!getToken());
  const navigate = useNavigate();

  useEffect(() => {
    if (!getToken()) return;
    api("/auth/me").then((r) => setUser(r.user)).catch(() => setToken(null)).finally(() => setReady(true));
  }, []);

  const login = useCallback((data) => { setToken(data.token); setUser(data.user); }, []);
  const logout = useCallback(() => { setToken(null); setUser(null); navigate("/login"); }, [navigate]);

  useEffect(() => {
    const h = () => logout();
    window.addEventListener("auth:expired", h);
    return () => window.removeEventListener("auth:expired", h);
  }, [logout]);

  if (!ready) return null;
  return <Ctx.Provider value={{ user, login, logout }}>{children}</Ctx.Provider>;
}
