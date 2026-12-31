import { useEffect, useState } from "react";
import api from "../api/client.js";

const KEY = "safetrip_photos_v1";
const memory = new Map();
const pending = new Map();

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    Object.entries(saved).forEach(([k, v]) => memory.set(k, v));
  } catch { /* ignore corrupt cache */ }
}
load();

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries([...memory].slice(-120))));
  } catch { /* storage full or unavailable */ }
}

/** One lookup per name, shared by everyone who asks; remembered between visits. Resolves to a URL or null. */
export function fetchPhoto(query) {
  const key = (query || "").trim().toLowerCase();
  if (!key) return Promise.resolve(null);
  if (memory.has(key)) return Promise.resolve(memory.get(key) || null);
  if (!pending.has(key)) {
    pending.set(key, api.get("/discover/photo", { params: { q: query } })
      .then((r) => { const image = r.data.image || ""; memory.set(key, image); persist(); return image || null; })
      .catch(() => null)
      .finally(() => pending.delete(key)));
  }
  return pending.get(key);
}

/** Photo from Wikipedia (via the API). Returns a URL or null. */
export function useDestinationPhoto(query) {
  const key = (query || "").trim().toLowerCase();
  const [photo, setPhoto] = useState(() => memory.get(key) || null);

  useEffect(() => {
    let alive = true;
    setPhoto(memory.get(key) || null);
    fetchPhoto(query).then((image) => { if (alive) setPhoto(image); });
    return () => { alive = false; };
  }, [key, query]);

  return photo;
}
