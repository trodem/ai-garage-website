import { NextResponse } from "next/server";
import {
  authFailureResponse,
  authorizeAdminRequest,
  queryFailed,
} from "@/lib/admin/serverAuth";
import { getSupabaseServiceClient } from "@/lib/admin/supabaseServiceClient";

export const dynamic = "force-dynamic";

const EMAIL_HISTORY_LIMIT = 50;

export async function GET(request: Request) {
  const auth = await authorizeAdminRequest(request);
  if (!auth.ok) {
    return authFailureResponse(auth);
  }

  const { data, error } = await getSupabaseServiceClient().rpc("admin_list_actions", {
    p_action: "email_sent",
    p_target_user_id: null,
    p_limit: EMAIL_HISTORY_LIMIT,
  });
  if (error) {
    return queryFailed("admin_list_actions_email_sent", error);
  }

  return NextResponse.json(data);
}
