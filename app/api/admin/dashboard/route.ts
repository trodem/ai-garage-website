import { NextResponse } from "next/server";
import {
  authFailureResponse,
  authorizeAdminRequest,
  queryFailed,
} from "@/lib/admin/serverAuth";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await authorizeAdminRequest(request);
  if (!auth.ok) {
    return authFailureResponse(auth);
  }

  const { data, error, status } = await auth.client.rpc(
    "admin_console_dashboard_metrics",
  );
  if (error) {
    return queryFailed("admin_console_dashboard_metrics", error, status);
  }

  return NextResponse.json(data);
}
