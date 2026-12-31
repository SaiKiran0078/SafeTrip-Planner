import { useCallback, useSyncExternalStore } from "react";
import { useAuth } from "../context/AuthContext.jsx";

/**
 * Small per-account preferences kept on this device: wishlist, pinned trips and planning defaults.
 * Storage can be unavailable (private mode), so every access is guarded.
 */
const listeners = new Set();
const cache = new Map();

function read(key, fallback) {
  if (cache.has(key)) return cache.get(key);
  let value = fallback;
  try {
    const raw = localStorage.getItem(key);
    if (raw) value = JSON.parse(raw);
  } catch { /* unreadable: use the fallback */ }
  cache.set(key, value);
  return value;
}

function write(key, value) {
  cache.set(key, value);
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* keep it in memory */ }
  listeners.forEach((l) => l());
}

const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function useStored(name, fallback) {
  const { user } = useAuth();
  const key = `safetrip_${name}_${user?.id ?? "guest"}`;
  const value = useSyncExternalStore(subscribe, () => read(key, fallback));
  const update = useCallback((next) => write(key, typeof next === "function" ? next(read(key, fallback)) : next), [key, fallback]);
  return [value, update];
}

const EMPTY = [];
export const DEFAULTS = { people: 2, style: "balanced", pace: "balanced", includeMeals: true };

export function useWishlist() {
  const [list, setList] = useStored("wishlist", EMPTY);
  const has = useCallback((name) => list.some((p) => p.name.toLowerCase() === name.toLowerCase()), [list]);
  const toggle = useCallback((place) => setList((cur) => (
    cur.some((p) => p.name.toLowerCase() === place.name.toLowerCase())
      ? cur.filter((p) => p.name.toLowerCase() !== place.name.toLowerCase())
      : [{ ...place, note: "" }, ...cur]
  )), [setList]);
  const setNote = useCallback((name, note) => setList((cur) => cur.map((p) => (p.name === name ? { ...p, note } : p))), [setList]);
  return { list, has, toggle, setNote };
}

export function usePins() {
  const [pins, setPins] = useStored("pins", EMPTY);
  const toggle = useCallback((id) => setPins((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id])), [setPins]);
  return { pins, toggle };
}

export const useRecentRoutes = () => useStored("recent_routes", EMPTY);

// Version 3.5 kept one shared list for everybody on the device: remove it.
try { localStorage.removeItem("safetrip_recent_routes"); } catch { /* private mode */ }

export const usePlanDefaults = () => useStored("defaults", DEFAULTS);
