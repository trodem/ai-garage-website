import { getSupabaseBrowserClient } from "@/lib/supabaseBrowserClient";
import { isSessionWithinDeadline } from "@/lib/admin/sessionDeadline";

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
  /** Unix seconds when this browser first stored the session. Not moved on refresh. */
  started_at?: number;
  /** Unix seconds of the last console request that was still inside the deadline. */
  last_active_at?: number;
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

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

/** Raw blob, including a legacy session that has tokens and no timestamps. */
function readStoredSession(): AdminSession | null {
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

/** Persists the console session. Call only after the server confirmed admin membership. */
export function storeSession(session: AdminSession): void {
  const now = nowSeconds();
  const stored: AdminSession = {
    ...session,
    started_at: session.started_at ?? now,
    last_active_at: session.last_active_at ?? now,
  };
  window.localStorage.setItem(ADMIN_SESSION_STORAGE_KEY, JSON.stringify(stored));
  notifySessionChanged();
}

let revokeFlight: Promise<boolean> | null = null;

/**
 * One revoke at a time. `getSession` starts it for an expired blob and returns immediately;
 * a later `await signOutEverywhere()` joins the same flight.
 */
function kickLatchedRevoke(): void {
  void signOutEverywhere();
}

export function getSession(): AdminSession | null {
  const session = readStoredSession();
  if (!session) {
    return null;
  }
  if (!isSessionWithinDeadline(session, nowSeconds())) {
    kickLatchedRevoke();
    return null;
  }
  return session;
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

async function postGlobalLogout(accessToken: string): Promise<number | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !anonKey) {
    return null;
  }
  const response = await fetch(`${supabaseUrl}/auth/v1/logout?scope=global`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      apikey: anonKey,
      "Content-Type": "application/json",
    },
  });
  return response.status;
}

function logoutSucceeded(status: number | null): boolean {
  return status !== null && status >= 200 && status < 300;
}

/**
 * Revokes every session of the account, then clears this browser.
 * Reads storage directly so an expired blob (no timestamps) is still revoked.
 * Resolves `true` when nothing was stored or a global revoke succeeded.
 */
export function signOutEverywhere(): Promise<boolean> {
  if (revokeFlight) {
    return revokeFlight;
  }
  revokeFlight = revokeStoredSession().finally(() => {
    revokeFlight = null;
  });
  return revokeFlight;
}

async function revokeStoredSession(): Promise<boolean> {
  const session = readStoredSession();
  let revoked = !session;
  try {
    if (session) {
      revoked = await revokeGlobal(session);
    }
  } catch {
    revoked = false;
  } finally {
    clearSession();
  }
  return revoked;
}

async function revokeGlobal(session: AdminSession): Promise<boolean> {
  const supabase = getSupabaseBrowserClient();
  try {
    const { error: setError } = await supabase.auth.setSession({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    });
    if (!setError) {
      const { error: signOutError } = await supabase.auth.signOut({ scope: "global" });
      if (!signOutError) {
        return true;
      }
    }
  } catch {
    // Fall through to the direct logout below.
  }

  let status = await postGlobalLogout(session.access_token);
  if (logoutSucceeded(status)) {
    return true;
  }
  if (status !== 401) {
    return false;
  }

  const { data, error } = await supabase.auth.refreshSession({
    refresh_token: session.refresh_token,
  });
  if (error || !data.session?.access_token) {
    return false;
  }
  status = await postGlobalLogout(data.session.access_token);
  return logoutSucceeded(status);
}

/**
 * Returns a session with a fresh access token, or `null` when the deadline has passed
 * or the token cannot be refreshed. Never moves `started_at`.
 */
export async function refreshIfNeeded(): Promise<AdminSession | null> {
  const session = getSession();
  if (!session) {
    return null;
  }

  if (session.expires_at - nowSeconds() > REFRESH_MARGIN_SECONDS) {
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

  if (!isSessionWithinDeadline(session, nowSeconds())) {
    await signOutEverywhere();
    return null;
  }

  const refreshed: AdminSession = {
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
    expires_at:
      data.session.expires_at ??
      Math.floor(Date.now() / 1000) + data.session.expires_in,
    started_at: session.started_at,
    last_active_at: session.last_active_at,
  };
  storeSession(refreshed);
  return refreshed;
}

/**
 * `fetch` for `/api/admin/*` with the bearer token attached.
 * Throws {@link AdminSessionMissingError} when there is no usable session;
 * a `401` response clears the stored session so the shell falls back to the login form.
 * `last_active_at` moves only while the session is still inside both limits.
 */
export async function adminFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const session = await refreshIfNeeded();
  if (!session) {
    throw new AdminSessionMissingError();
  }

  const now = nowSeconds();
  if (!isSessionWithinDeadline(session, now)) {
    await signOutEverywhere();
    throw new AdminSessionMissingError();
  }

  storeSession({ ...session, last_active_at: now });

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${session.access_token}`);

  const response = await fetch(path, { ...init, headers });
  if (response.status === 401) {
    clearSession();
  }
  return response;
}
