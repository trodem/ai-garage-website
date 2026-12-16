import { NextResponse } from "next/server";
import {
  authFailureResponse,
  authorizeAdminRequest,
  queryFailed,
} from "@/lib/admin/serverAuth";
import { getSupabaseServiceClient } from "@/lib/admin/supabaseServiceClient";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await authorizeAdminRequest(request);
  if (!auth.ok) {
    return authFailureResponse(auth);
  }

  const { data, error } = await getSupabaseServiceClient().rpc(
    "admin_dashboard_metrics",
  );
  if (error) {
    return queryFailed("admin_dashboard_metrics", error);
  }

  return NextResponse.json(data);
}
