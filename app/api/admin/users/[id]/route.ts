import { NextResponse } from "next/server";
import { z } from "zod";
import {
  authFailureResponse,
  authorizeAdminRequest,
  queryFailed,
} from "@/lib/admin/serverAuth";
import { getSupabaseServiceClient } from "@/lib/admin/supabaseServiceClient";

export const dynamic = "force-dynamic";

const idSchema = z.string().uuid();

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeAdminRequest(request);
  if (!auth.ok) {
    return authFailureResponse(auth);
  }

  const { id } = await context.params;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid user id" }, { status: 400 });
  }

  const { data, error } = await getSupabaseServiceClient().rpc("admin_user_detail", {
    p_user_id: parsedId.data,
  });
  if (error) {
    return queryFailed("admin_user_detail", error);
  }
  if (!data) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  return NextResponse.json(data);
}
