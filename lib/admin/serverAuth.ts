import { NextResponse } from "next/server";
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
  | { ok: false; status: 401 | 403 | 500 };

export function unauthorized(): NextResponse {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export function notAuthorized(): NextResponse {
  return NextResponse.json({ error: "Not authorized" }, { status: 403 });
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
  if (result.status === 403) return notAuthorized();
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
 * Re-authorizes one `/api/admin/*` request:
 * bearer token → `auth.getUser` → active `platform_admins` row (`revoked_at IS NULL`).
 * - no / bad token → 401 (not logged)
 * - valid token, no active admin row → 403 + one `admin_auth_denied` row
 * - missing server env → 500
 */
export async function authorizeAdminRequest(
  request: Request,
): Promise<AdminAuthResult> {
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
    const { error: logError } = await client.from("admin_actions").insert({
      actor_user_id: user.id,
      action: "admin_auth_denied",
    });
    if (logError) {
      console.error("admin_auth_denied_log_failed", {
        message: logError.message,
        code: logError.code,
      });
    }
    return { ok: false, status: 403 };
  }

  return { ok: true, userId: user.id, email: user.email ?? "" };
}
