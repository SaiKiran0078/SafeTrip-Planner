import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "../api/client.js";

/**
 * Data that stays fresh by itself: loads on mount / when `deps` change, re-checks every `interval` ms while the tab is
 * visible, and refreshes immediately when the tab regains focus or the network comes back. Call `refresh()` right after
 * a change (or `mutate()` for an instant optimistic update) so people see their own edits at once.
 * Responses that arrive out of order are discarded.
 */
export function useLive(fetcher, deps = [], { interval = 20_000, enabled = true } = {}) {
  const [state, setState] = useState({ data: null, error: "", loading: enabled, updatedAt: null });
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const seq = useRef(0);

  const refresh = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const data = await fetcherRef.current();
      if (mine !== seq.current) return undefined;
      setState({ data, error: "", loading: false, updatedAt: Date.now() });
      return data;
    } catch (err) {
      if (mine !== seq.current) return undefined;
      setState((s) => ({ ...s, error: errorMessage(err), loading: false }));
      return undefined;
    }
  }, []);

  const mutate = useCallback((fn) => setState((s) => ({ ...s, data: s.data == null ? s.data : fn(s.data) })), []);

  useEffect(() => {
    if (!enabled) return undefined;
    setState((s) => ({ ...s, loading: s.data == null, error: "" }));
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);

  useEffect(() => {
    if (!enabled) return undefined;
    const visible = () => document.visibilityState === "visible";
    const tick = () => { if (visible() && navigator.onLine) refresh(); };
    const timer = interval ? setInterval(tick, interval) : null;
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    window.addEventListener("online", tick);
    return () => {
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
      window.removeEventListener("online", tick);
    };
  }, [enabled, interval, refresh]);

  return { ...state, refresh, mutate };
}
