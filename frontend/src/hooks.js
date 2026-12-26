import { useEffect, useState } from "react";
import api from "./api/client.js";

export function useModelStatus() {
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    api.get("/api/model/status").then((r) => setStatus(r.data)).catch(() => setError(true));
  }, []);
  return { status, error };
}

export function useLocalSetting(key, initial) {
  const [value, setValue] = useState(() => {
    try { const v = localStorage.getItem(key); return v == null ? initial : JSON.parse(v); } catch { return initial; }
  });
  const update = (v) => { setValue(v); try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage unavailable */ } };
  return [value, update];
}
