import { config } from "../config/index.js";

export class UpstreamError extends Error {
  constructor(message, { status, cause } = {}) {
    super(message);
    this.name = "UpstreamError";
    this.status = status;
    this.cause = cause;
  }
}

/** fetch + timeout + JSON parsing with errors normalised to UpstreamError. */
export async function fetchJson(url, { fetchImpl = fetch, timeoutMs = 12_000, method = "GET", headers = {}, body } = {}) {
  let res;
  try {
    res = await fetchImpl(url, {
      method,
      body,
      headers: { "User-Agent": config.userAgent, Accept: "application/json", ...headers },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw new UpstreamError(err?.name === "TimeoutError" ? "Upstream timed out" : "Upstream unreachable", { cause: err });
  }
  if (!res.ok) throw new UpstreamError(`Upstream responded ${res.status}`, { status: res.status });
  try {
    return await res.json();
  } catch (err) {
    throw new UpstreamError("Upstream returned invalid JSON", { cause: err });
  }
}
