import axios from "axios";

const TOKEN_KEY = "safetrip_token";

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
  timeout: 25_000,
  headers: { Accept: "application/json" },
});

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    // Expired/invalid token anywhere -> back to the login page.
    if (err.response?.status === 401 && tokenStore.get() && err.config?.url && !err.config.url.startsWith("/auth/")) {
      tokenStore.clear();
      clearOfflineData();
      window.location.assign("/login");
    }
    return Promise.reject(err);
  }
);

/** Private offline copies (trip summaries) must not outlive the session. */
export function clearOfflineData() {
  try {
    navigator.serviceWorker?.controller?.postMessage("clear-private");
  } catch { /* service worker not available */ }
}

export const isNetworkError = (err) => !err?.response && (err?.code === "ERR_NETWORK" || err?.message === "Network Error" || (typeof navigator !== "undefined" && !navigator.onLine));

/** Turn any axios error into a readable message. */
export function errorMessage(err) {
  if (isNetworkError(err)) return "You appear to be offline. Check your connection and try again.";
  if (err?.code === "ECONNABORTED") return "The request took too long. Please try again.";
  const data = err?.response?.data;
  if (data?.details?.length) return data.details.map((d) => (d.field ? `${d.field}: ${d.message}` : d.message)).join(", ");
  return data?.error || err?.message || "Something went wrong";
}

export default api;
