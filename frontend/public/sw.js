/* SafeTrip service worker: offline app shell + session-isolated, read-only trip copies. */
const VERSION = "safetrip-v12";
const SHELL_CACHE = `${VERSION}-shell`;
const API_CACHE_PREFIX = `${VERSION}-api-`;
const OFFLINE_API = /^\/api\/trips\/\d+\/(summary|weather|safety)$/;

async function sessionCacheName(request) {
  const authorization = request.headers.get("Authorization") || "anonymous";
  const bytes = new TextEncoder().encode(authorization);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const fingerprint = [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, "0")).join("");
  return `${API_CACHE_PREFIX}${fingerprint}`;
}

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(["/", "/favicon.svg", "/manifest.webmanifest"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "clear-private") {
    event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith(API_CACHE_PREFIX)).map((key) => caches.delete(key)))));
  }
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (OFFLINE_API.test(url.pathname)) {
    event.respondWith((async () => {
      const cacheName = await sessionCacheName(request);
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(cacheName);
          await cache.put(url.pathname + url.search, response.clone());
        }
        return response;
      } catch {
        const cached = await caches.open(cacheName).then((cache) => cache.match(url.pathname + url.search));
        return cached || new Response(JSON.stringify({ error: "You are offline and this trip has not been saved for offline use yet." }), {
          status: 503,
          headers: { "Content-Type": "application/json" },
        });
      }
    })());
    return;
  }

  if (url.pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match("/")));
    return;
  }
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(caches.open(SHELL_CACHE).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    }));
  }
});
