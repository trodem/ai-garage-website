import type { SupabaseClient, User } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import {
  AdminConfigError,
  createAdminUserClient,
  readAdminSupabaseConfig,
} from "./supabaseUserClient";

export type AdminIdentity = {
  userId: string;
  email: string;
};

/** A request that passed {@link authorizeAdminRequest}: the identity plus a client acting as that admin. */
export type AdminAuthSuccess = AdminIdentity & {
  ok: true;
  /** The validated Supabase user (read from the verified token; used for factors). */
  user: User;
  /** Per-request client carrying the admin's own token (never the service-role key). */
  client: SupabaseClient;
};

export type AdminAuthResult =
  | AdminAuthSuccess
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

/**
 * Maps a failed admin query to its response. The database enforces access (ADR-117), so a
 * refusal can still surface here: HTTP 401 (token no longer valid) → 401, SQLSTATE `42501`
 * (not an active aal2 admin) → 403 `Not authorized`. Anything else is logged (message + code
 * only, never the token) and returned as a generic 500.
 */
export function queryFailed(
  context: string,
  error: { message: string; code?: string },
  httpStatus?: number,
): NextResponse {
  if (httpStatus === 401) return unauthorized();
  if (error.code === "42501") return notAuthorized();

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

export interface AuthorizeAdminOptions {
  /**
   * Minimum authentication assurance. Defaults to `"aal2"` (password + TOTP).
   * Only `GET /api/admin/mfa/status` may pass `"aal1"`: it returns `{ enrolled }` and no console data.
   */
  minAal?: "aal1" | "aal2";
}

/**
 * Re-authorizes one `/api/admin/*` request:
 * env → bearer token → `auth.getUser` → `admin_console_authorize(minAal)`, where the database
 * checks the live session, the active `platform_admins` row and the assurance level (`aal2` +
 * TOTP by default) and writes the deduped `admin_auth_denied` row (ADR-117).
 * - missing server env → 500
 * - no / bad token, or a session the database no longer knows → 401 (not logged)
 * - valid token, no active admin row → 403 `Not authorized`
 * - active admin without a completed TOTP step → 403 `MFA required` (`code: "mfa_required"`)
 */
export async function authorizeAdminRequest(
  request: Request,
  options: AuthorizeAdminOptions = {},
): Promise<AdminAuthResult> {
  const minAal = options.minAal ?? "aal2";

  let config: ReturnType<typeof readAdminSupabaseConfig>;
  try {
    config = readAdminSupabaseConfig();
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

  const client = createAdminUserClient(config, token);

  const { data: userData, error: userError } = await client.auth.getUser(token);
  const user = userData?.user;
  if (userError || !user) {
    return { ok: false, status: 401 };
  }

  const { data: status, error: authorizeError } = await client.rpc(
    "admin_console_authorize",
    { p_min_aal: minAal },
  );
  if (authorizeError) {
    console.error("admin_authorize_failed", {
      message: authorizeError.message,
      code: authorizeError.code,
    });
    return { ok: false, status: 500 };
  }

  switch (status) {
    case "ok":
      return { ok: true, userId: user.id, email: user.email ?? "", user, client };
    case "unauthorized":
      return { ok: false, status: 401 };
    case "not_admin":
      return { ok: false, status: 403 };
    case "mfa_required":
      return { ok: false, status: 403, reason: "mfa_required" };
    default:
      // Unknown status from the database: fail closed.
      console.error("admin_authorize_unexpected_status", { status: String(status) });
      return { ok: false, status: 500 };
  }
}
