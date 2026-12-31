/** Tiny in-memory TTL cache with LRU eviction and in-flight request de-duplication. */
export function createCache({ ttlMs, max = 500 }) {
  const store = new Map();
  const inflight = new Map();

  function get(key) {
    const hit = store.get(key);
    if (!hit) return undefined;
    if (Date.now() - hit.at > ttlMs) {
      store.delete(key);
      return undefined;
    }
    store.delete(key); // refresh recency
    store.set(key, hit);
    return hit.value;
  }

  function set(key, value) {
    store.set(key, { at: Date.now(), value });
    while (store.size > max) store.delete(store.keys().next().value);
    return value;
  }

  /** Returns the cached value or runs `producer` once, even for concurrent callers. Failures are not cached. */
  function wrap(key, producer) {
    const cached = get(key);
    if (cached !== undefined) return Promise.resolve(cached);
    if (inflight.has(key)) return inflight.get(key);
    const promise = (async () => {
      try {
        return set(key, await producer());
      } finally {
        inflight.delete(key);
      }
    })();
    inflight.set(key, promise);
    return promise;
  }

  return { get, set, wrap, clear: () => store.clear(), size: () => store.size };
}
