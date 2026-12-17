import { NextResponse } from "next/server";
import {
  authFailureResponse,
  authorizeAdminRequest,
  queryFailed,
} from "@/lib/admin/serverAuth";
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

  const { error, status } = await auth.client.rpc("admin_console_record_sign_in");
  if (error) {
    return queryFailed("admin_console_record_sign_in", error, status);
  }

  return NextResponse.json({ userId: auth.userId, email: auth.email });
}
