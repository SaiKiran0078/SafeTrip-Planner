import { useEffect, useRef, useState } from "react";
import { errorMessage } from "../api/client.js";

/**
 * Runs one search per chosen type and remembers each answer, so switching types on and off is instant.
 * Searches run one after another: the public map servers only take a couple at a time.
 * `context` identifies the area or road; a new context starts over.
 */
export function useKindSearch(context, kinds, fetchKind) {
  const cache = useRef(new Map());
  const [, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const wanted = kinds.map((k) => k.key).join(",");

  useEffect(() => {
    let stale = false;
    setError("");
    const missing = context ? kinds.filter((k) => !cache.current.has(`${context}|${k.key}`)) : [];
    setBusy(missing.length > 0);
    (async () => {
      for (const kind of missing) {
        try {
          const places = await fetchKind(kind);
          cache.current.set(`${context}|${kind.key}`, places);
        } catch (err) {
          if (!stale) setError(errorMessage(err));
        }
        if (stale) return;
        setVersion((v) => v + 1);
      }
      setBusy(false);
    })();
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [context, wanted, attempt]);

  const seen = new Set();
  const places = (context ? kinds : []).flatMap((k) => cache.current.get(`${context}|${k.key}`) || []).filter((p) => !seen.has(p.id) && seen.add(p.id));
  return { places, busy, error, retry: () => setAttempt((n) => n + 1) };
}
