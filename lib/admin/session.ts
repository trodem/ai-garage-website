import { getSupabaseBrowserClient } from "@/lib/supabaseBrowserClient";

/** Browser-only admin session store (localStorage). Server routes re-authorize every call. */

export const ADMIN_SESSION_STORAGE_KEY = "gariq-admin-session";
const SESSION_CHANGED_EVENT = "gariq-admin-session-changed";
/** Refresh when fewer than this many seconds are left on the access token. */
const REFRESH_MARGIN_SECONDS = 60;

export interface AdminSession {
  access_token: string;
  refresh_token: string;
  /** Unix seconds. */
  expires_at: number;
}

export class AdminSessionMissingError extends Error {
  constructor() {
    super("No admin session");
    this.name = "AdminSessionMissingError";
  }
}

function isAdminSession(value: unknown): value is AdminSession {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.access_token === "string" &&
    typeof candidate.refresh_token === "string" &&
    typeof candidate.expires_at === "number"
  );
}

function notifySessionChanged(): void {
  window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
}

/** Persists the console session. Call only after the server confirmed admin membership. */
export function storeSession(session: AdminSession): void {
  window.localStorage.setItem(ADMIN_SESSION_STORAGE_KEY, JSON.stringify(session));
  notifySessionChanged();
}

export function getSession(): AdminSession | null {
  const raw = window.localStorage.getItem(ADMIN_SESSION_STORAGE_KEY);
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return isAdminSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Removes the console session only (never touches other localStorage keys). */
export function clearSession(): void {
  window.localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
  notifySessionChanged();
}

/** Calls `listener` whenever the stored session is set or cleared. Returns an unsubscribe fn. */
export function subscribeSession(listener: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === ADMIN_SESSION_STORAGE_KEY || event.key === null) {
      listener();
    }
  };
  window.addEventListener(SESSION_CHANGED_EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(SESSION_CHANGED_EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * Password sign-in. Supabase enforces Turnstile server-side, so a captcha token is
 * mandatory — there is no captcha-less fallback.
 * Returns the session WITHOUT storing it: the caller verifies admin membership via
 * `POST /api/admin/session` and only then calls {@link storeSession}.
 */
export async function signIn(
  email: string,
  password: string,
  captchaToken: string,
): Promise<AdminSession> {
  if (!captchaToken) {
    throw new Error("Captcha token missing");
  }

  const supabase = getSupabaseBrowserClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
    options: { captchaToken },
  });

  if (error) {
    throw error;
  }
  const session = data.session;
  if (!session) {
    throw new Error("Sign-in returned no session");
  }

  return {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at:
      session.expires_at ?? Math.floor(Date.now() / 1000) + session.expires_in,
  };
}

/**
 * Signs out for real: revokes every session of the account on the server
 * (`scope: "global"`, the console has a single operator), then clears the stored session.
 * The browser client does not persist sessions, so the stored tokens are loaded into it first.
 * The stored session is ALWAYS cleared, even when the network call fails.
 */
export async function signOutEverywhere(): Promise<void> {
  const session = getSession();
  try {
    if (session) {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.auth.setSession({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      });
      if (!error) {
        await supabase.auth.signOut({ scope: "global" });
      }
    }
  } catch {
    // Network failure: the local session is still dropped below.
  } finally {
    clearSession();
  }
}

/** Returns a session with a fresh access token, or `null` (and clears storage) when it cannot be refreshed. */
export async function refreshIfNeeded(): Promise<AdminSession | null> {
  const session = getSession();
  if (!session) {
    return null;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (session.expires_at - nowSeconds > REFRESH_MARGIN_SECONDS) {
    return session;
  }

  const supabase = getSupabaseBrowserClient();
  const { data, error } = await supabase.auth.refreshSession({
    refresh_token: session.refresh_token,
  });

  if (error || !data.session) {
    clearSession();
    return null;
  }

  const refreshed: AdminSession = {
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
    expires_at:
      data.session.expires_at ??
      Math.floor(Date.now() / 1000) + data.session.expires_in,
  };
  storeSession(refreshed);
  return refreshed;
}

/**
 * `fetch` for `/api/admin/*` with the bearer token attached.
 * Throws {@link AdminSessionMissingError} when there is no usable session;
 * a `401` response clears the stored session so the shell falls back to the login form.
 */
export async function adminFetch(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const session = await refreshIfNeeded();
  if (!session) {
    throw new AdminSessionMissingError();
  }

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${session.access_token}`);

  const response = await fetch(path, { ...init, headers });
  if (response.status === 401) {
    clearSession();
  }
  return response;
}
