import { NextResponse } from "next/server";
import {
  authFailureResponse,
  authorizeAdminRequest,
  queryFailed,
} from "@/lib/admin/serverAuth";
import { getSupabaseServiceClient } from "@/lib/admin/supabaseServiceClient";

export const dynamic = "force-dynamic";

/** Restores the signed-in admin identity (used by the sidebar). */
export async function GET(request: Request) {
  const auth = await authorizeAdminRequest(request);
  if (!auth.ok) {
    return authFailureResponse(auth);
  }
  return NextResponse.json({ userId: auth.userId, email: auth.email });
}

/** Confirms admin membership after a successful sign-in and logs `admin_sign_in`. */
export async function POST(request: Request) {
  const auth = await authorizeAdminRequest(request);
  if (!auth.ok) {
    return authFailureResponse(auth);
  }

  const { error } = await getSupabaseServiceClient()
    .from("admin_actions")
    .insert({ actor_user_id: auth.userId, action: "admin_sign_in" });
  if (error) {
    return queryFailed("admin_sign_in_log", error);
  }

  return NextResponse.json({ userId: auth.userId, email: auth.email });
}
