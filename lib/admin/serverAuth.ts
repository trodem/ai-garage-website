import { NextResponse } from "next/server";
import { meetsAal2, readAuthAssurance } from "./assurance";
import { DENIAL_DEDUPE_MINUTES } from "./limits";
import {
  AdminConfigError,
  getSupabaseServiceClient,
} from "./supabaseServiceClient";

export type AdminIdentity = {
  userId: string;
  email: string;
};

export type AdminAuthResult =
  | ({ ok: true } & AdminIdentity)
  | { ok: false; status: 401 | 403 | 500; reason?: "mfa_required" };

export function unauthorized(): NextResponse {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export function notAuthorized(): NextResponse {
  return NextResponse.json({ error: "Not authorized" }, { status: 403 });
}

/** Authenticated active admin whose session has not completed the TOTP step (aal1). */
export function mfaRequired(): NextResponse {
  return NextResponse.json(
    { error: "MFA required", code: "mfa_required" },
    { status: 403 },
  );
}

export function serverMisconfigured(): NextResponse {
  return NextResponse.json(
    { error: "Server misconfigured: admin console environment is incomplete." },
    { status: 500 },
  );
}

/** Maps a failed {@link AdminAuthResult} to its JSON response. */
export function authFailureResponse(
  result: Extract<AdminAuthResult, { ok: false }>,
): NextResponse {
  if (result.status === 401) return unauthorized();
  if (result.status === 403) {
    return result.reason === "mfa_required" ? mfaRequired() : notAuthorized();
  }
  return serverMisconfigured();
}

/** Logs a failed admin query (message + code only) and returns a generic 500. */
export function queryFailed(
  context: string,
  error: { message: string; code?: string },
): NextResponse {
  console.error("admin_query_failed", {
    context,
    message: error.message,
    code: error.code,
  });
  return NextResponse.json({ error: "Query failed" }, { status: 500 });
}

function readBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) {
    return null;
  }
  return header.slice("Bearer ".length).trim() || null;
}

/**
 * Records an `admin_auth_denied` row, at most one per actor per {@link DENIAL_DEDUPE_MINUTES}
 * minutes: any authenticated user can call `/api/admin/*`, so unthrottled logging could be
 * flooded. A concurrent duplicate is acceptable (no lock).
 */
async function recordDenial(
  client: ReturnType<typeof getSupabaseServiceClient>,
  actorUserId: string,
  metadata?: Record<string, string>,
): Promise<void> {
  const since = new Date(
    Date.now() - DENIAL_DEDUPE_MINUTES * 60_000,
  ).toISOString();

  const { data: recent, error: recentError } = await client
    .from("admin_actions")
    .select("id")
    .eq("actor_user_id", actorUserId)
    .eq("action", "admin_auth_denied")
    .gte("created_at", since)
    .limit(1);

  if (recentError) {
    console.error("admin_auth_denied_dedupe_failed", {
      message: recentError.message,
      code: recentError.code,
    });
    return;
  }
  if (recent && recent.length > 0) {
    return;
  }

  const { error: logError } = await client.from("admin_actions").insert({
    actor_user_id: actorUserId,
    action: "admin_auth_denied",
    ...(metadata ? { metadata } : {}),
  });
  if (logError) {
    console.error("admin_auth_denied_log_failed", {
      message: logError.message,
      code: logError.code,
    });
  }
}

export interface AuthorizeAdminOptions {
  /**
   * Minimum authentication assurance. Defaults to `"aal2"` (password + TOTP).
   * Only `GET /api/admin/mfa/status` may pass `"aal1"`: it returns `{ enrolled }` and no console data.
   */
  minAal?: "aal1" | "aal2";
}

/**
 * Re-authorizes one `/api/admin/*` request:
 * bearer token → `auth.getUser` → active `platform_admins` row (`revoked_at IS NULL`)
 * → assurance level (`aal2` by default).
 * - no / bad token → 401 (not logged)
 * - valid token, no active admin row → 403 `Not authorized` + a deduped `admin_auth_denied` row
 * - active admin without a completed TOTP step → 403 `MFA required` (`code: "mfa_required"`)
 *   + a deduped `admin_auth_denied` row with `metadata.reason = "mfa_required"`
 * - missing server env → 500
 */
export async function authorizeAdminRequest(
  request: Request,
  options: AuthorizeAdminOptions = {},
): Promise<AdminAuthResult> {
  const minAal = options.minAal ?? "aal2";
  let client: ReturnType<typeof getSupabaseServiceClient>;
  try {
    client = getSupabaseServiceClient();
  } catch (err) {
    if (err instanceof AdminConfigError) {
      console.error("admin_console_misconfigured", { message: err.message });
      return { ok: false, status: 500 };
    }
    throw err;
  }

  const token = readBearerToken(request);
  if (!token) {
    return { ok: false, status: 401 };
  }

  const { data: userData, error: userError } = await client.auth.getUser(token);
  const user = userData?.user;
  if (userError || !user) {
    return { ok: false, status: 401 };
  }

  const { data: adminRow, error: adminError } = await client
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .is("revoked_at", null)
    .maybeSingle();

  if (adminError) {
    console.error("admin_lookup_failed", {
      message: adminError.message,
      code: adminError.code,
    });
    return { ok: false, status: 500 };
  }

  if (!adminRow) {
    await recordDenial(client, user.id);
    return { ok: false, status: 403 };
  }

  // `getUser` just validated this exact token, so its claims can be read without re-verifying.
  if (minAal === "aal2" && !meetsAal2(readAuthAssurance(token))) {
    await recordDenial(client, user.id, { reason: "mfa_required" });
    return { ok: false, status: 403, reason: "mfa_required" };
  }

  return { ok: true, userId: user.id, email: user.email ?? "" };
}
