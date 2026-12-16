import { NextResponse } from "next/server";
import {
  authFailureResponse,
  authorizeAdminRequest,
  queryFailed,
} from "@/lib/admin/serverAuth";
import { getSupabaseServiceClient } from "@/lib/admin/supabaseServiceClient";

export const dynamic = "force-dynamic";

/**
 * Whether the signed-in ACTIVE admin already has a verified TOTP factor.
 * The only admin route that accepts an `aal1` token (password only): the login form needs it
 * to choose between the code step and the one-time enrollment step. It returns `{ enrolled }`
 * and nothing else; non-admins and revoked admins get 403.
 */
export async function GET(request: Request) {
  const auth = await authorizeAdminRequest(request, { minAal: "aal1" });
  if (!auth.ok) {
    return authFailureResponse(auth);
  }

  const { data, error } = await getSupabaseServiceClient().auth.admin.mfa.listFactors({
    userId: auth.userId,
  });
  if (error) {
    return queryFailed("mfa_list_factors", error);
  }

  const enrolled = data.factors.some(
    (factor) => factor.factor_type === "totp" && factor.status === "verified",
  );
  return NextResponse.json({ enrolled });
}
