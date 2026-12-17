import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Thrown when the admin console server environment is incomplete (maps to HTTP 500). */
export class AdminConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdminConfigError";
  }
}

type AdminSupabaseConfig = { url: string; anonKey: string };

/** Reads the public Supabase config; throws {@link AdminConfigError} when incomplete. */
export function readAdminSupabaseConfig(): AdminSupabaseConfig {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    throw new AdminConfigError(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY",
    );
  }
  return { url, anonKey };
}

/**
 * Supabase client for one `/api/admin/*` request, acting as the signed-in admin (ADR-117).
 * It uses the public anon key plus the admin's own access token, so every call runs with the
 * `authenticated` role and the database decides access (`admin_console_*` RPCs). It carries no
 * elevated privilege and is created per request, never cached: a module-level client would
 * leak one admin's token into the next request. Neither the key nor the token is logged.
 */
export function createAdminUserClient(
  config: AdminSupabaseConfig,
  accessToken: string,
): SupabaseClient {
  if (typeof window !== "undefined") {
    throw new Error("createAdminUserClient is server-only and must not run in the browser.");
  }

  return createClient(config.url, config.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  });
}
