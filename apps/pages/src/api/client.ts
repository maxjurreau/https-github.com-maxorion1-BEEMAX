export interface ApiError extends Error { status?: number; }

function errorMessage(body: unknown, fallback: string): string {
  if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string") return body.error;
  if (typeof body === "string" && body.trim()) {
    const text = body.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    if (text && !/^<!doctype html/i.test(body)) return text.slice(0, 500);
  }
  return fallback;
}

export function makeApiError(status: number, body: unknown): ApiError {
  const error = new Error(errorMessage(body, `API Error ${status}`)) as ApiError;
  error.status = status;
  return error;
}

export function isRetryableApiError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const status = (error as ApiError).status;
  return status === undefined || status >= 500;
}

let staffToken = "";
export function setStaffToken(token: string) { staffToken = token; }
export const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  if (staffToken && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${staffToken}`);
  if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, { ...options, headers });
  } catch (cause) {
    if (cause instanceof Error) throw cause;
    throw new Error("Network request failed");
  }

  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (!response.ok) {
    let body: unknown;
    if (contentType.includes("json")) body = await response.json().catch(() => undefined);
    else body = await response.text().catch(() => "");
    if (response.status === 401 && staffToken) window.dispatchEvent(new Event("portal-session-expired"));
    throw makeApiError(response.status, body);
  }
  if (response.status === 204) return undefined as T;
  if (contentType.includes("json")) return response.json() as Promise<T>;
  const text = await response.text();
  if (!text.trim()) return undefined as T;
  try { return JSON.parse(text) as T; } catch { throw new Error("The API returned an unexpected non-JSON response"); }
}

/** Retry idempotent reads at most three times for network and server failures. */
export async function apiWithRetry<T>(path: string, options: RequestInit = {}, maxAttempts = 3): Promise<T> {
  const attempts = Math.max(1, Math.min(3, Math.floor(maxAttempts)));
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try { return await api<T>(path, options); }
    catch (error) {
      lastError = error;
      if (!isRetryableApiError(error) || attempt === attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, 150 * attempt));
    }
  }
  throw lastError;
}
