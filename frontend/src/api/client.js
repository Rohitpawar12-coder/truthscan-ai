import axios from "axios";

// Token lives in localStorage for simplicity. For stricter XSS resistance move to an httpOnly cookie.
const TOKEN_KEY = "ts_token";
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || "" });

api.interceptors.request.use((cfg) => {
  const t = getToken();
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

api.interceptors.response.use(
  (r) => r,
  (err) => {
    const url = err.config?.url || "";
    if (err.response?.status === 401 && !url.includes("/auth/login") && !url.includes("/auth/register")) {
      setToken(null);
      if (!["/login", "/register", "/"].includes(window.location.pathname)) window.location.assign("/login");
    }
    return Promise.reject(err);
  }
);

export const isModelNotReady = (err) => err?.response?.data?.detail?.code === "MODEL_NOT_READY";

export function errorMessage(err) {
  if (!err.response) return "Cannot reach the server. Check your connection and try again.";
  const d = err.response.data?.detail;
  if (typeof d === "string") return d;
  if (d?.message) return d.message;
  if (Array.isArray(d)) return d.map((e) => `${(e.loc || []).slice(1).join(".")}: ${e.msg}`).join("; ");
  return `Request failed (${err.response.status}).`;
}

export default api;
