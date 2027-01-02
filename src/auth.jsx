import { createContext, useContext, useState, useEffect, useCallback } from "react";

const API = (import.meta.env.VITE_API_URL || "http://localhost:3000").replace(/\/$/, "");
const ADMIN_TOKEN_TTL_MS = 5 * 60 * 1000;
const AuthCtx = createContext(null);

const getTokenExpiryDelay = (jwt) => {
  try {
    const payload = jwt.split(".")[1];
    if (!payload) return ADMIN_TOKEN_TTL_MS;
    const normalizedPayload = payload.replace(/-/g, "+").replace(/_/g, "/");
    const paddedPayload = normalizedPayload.padEnd(normalizedPayload.length + ((4 - (normalizedPayload.length % 4)) % 4), "=");
    const { exp } = JSON.parse(globalThis.atob(paddedPayload));
    if (typeof exp === "number") return Math.max(0, exp * 1000 - Date.now());
  } catch {
    // Fall back to the backend's configured admin-token lifetime.
  }
  return ADMIN_TOKEN_TTL_MS;
};

export function useAuth() { return useContext(AuthCtx); }

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => sessionStorage.getItem("adminToken"));
  const [adminToken, setAdminToken] = useState(() => sessionStorage.getItem("adminToken"));
  const [user, setUser] = useState(() => {
    const u = sessionStorage.getItem("adminUser");
    if (!u) return null;
    try { return JSON.parse(u); } catch { sessionStorage.removeItem("adminUser"); return null; }
  });

  const logout = useCallback(() => {
    setToken(null);
    setAdminToken(null);
    setUser(null);
    sessionStorage.removeItem("adminToken");
    sessionStorage.removeItem("authToken");
    sessionStorage.removeItem("adminUser");
  }, []);

  useEffect(() => {
    if (!token) return undefined;
    const expiryTimer = setTimeout(logout, getTokenExpiryDelay(token));
    return () => clearTimeout(expiryTimer);
  }, [token, logout]);

  const login = (t, u) => {
    const verifiedToken = typeof t === "string" ? t.trim() : "";
    if (!verifiedToken) return false;
    sessionStorage.setItem("adminToken", verifiedToken);
    sessionStorage.removeItem("authToken");
    sessionStorage.setItem("adminUser", JSON.stringify(u));
    setToken(verifiedToken);
    setAdminToken(verifiedToken);
    setUser(u);
    return true;
  };

  const api = useCallback(async (path, opts = {}) => {
    const { adminToken: requestedAdminToken, ...requestOptions } = opts;
    const headers = { "Content-Type": "application/json", ...(requestOptions.headers || {}) };
    const requested = typeof requestedAdminToken === "string" ? requestedAdminToken.trim() : "";
    const storedAdminToken = sessionStorage.getItem("adminToken")?.trim() || "";
    const admin = requested || storedAdminToken || adminToken || token;
    if (admin) headers.Authorization = "Bearer " + admin;
    const res = await fetch(API + path, { ...requestOptions, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || res.statusText || String(res.status));
    return data;
  }, [token, adminToken]);

  return (
    <AuthCtx.Provider value={{ token, adminToken, user, login, logout, api, isAdmin: user?.role === "admin", isModerator: user?.role === "moderator" }}>
      {children}
    </AuthCtx.Provider>
  );
}