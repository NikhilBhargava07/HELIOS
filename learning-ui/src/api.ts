/**
 * Minimal typed API client for the learning dashboard.
 *
 * The surrounding page has its own apiFetch in frontend/js/api.js, but that is a
 * classic script sharing globals. Reaching into `window` for it would couple this
 * bundle to script load order and give up type safety, so the two constants it
 * needs are repeated here instead. If the API base or token key ever changes,
 * frontend/js/api.js is the other place to update.
 */

const API_BASE_URL = "https://ofow6dmpv8.execute-api.us-east-1.amazonaws.com";
const TOKEN_STORAGE_KEY = "helios.auth.tokens";

/** Read the Cognito ID token the Hosted UI login stored. */
export function getIdToken(): string {
  try {
    const raw = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) {
      return "";
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null && "id_token" in parsed) {
      const token = (parsed as { id_token?: unknown }).id_token;
      return typeof token === "string" ? token : "";
    }
    return "";
  } catch {
    // A malformed or unreadable token store means signed out, not a crash.
    return "";
  }
}

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/**
 * GET an authenticated JSON route.
 *
 * `signal` is required rather than optional so every caller has to think about
 * cancellation; a dashboard that keeps a fetch alive after its tab closes will
 * set state on an unmounted tree.
 */
export async function getJson<T>(path: string, signal: AbortSignal): Promise<T> {
  const token = getIdToken();
  if (!token) {
    throw new ApiError(401, "Sign in to see what HELIOS has learned.");
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });

  if (!response.ok) {
    throw new ApiError(
      response.status,
      response.status === 401
        ? "That session has expired. Sign in again to continue."
        : `The learning summary could not be loaded (status ${response.status}).`,
    );
  }

  return (await response.json()) as T;
}
