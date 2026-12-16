import { NextResponse } from "next/server";
import {
  authFailureResponse,
  authorizeAdminRequest,
  queryFailed,
} from "@/lib/admin/serverAuth";
import { getSupabaseServiceClient } from "@/lib/admin/supabaseServiceClient";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;
const MAX_SEARCH_LENGTH = 200;

export async function GET(request: Request) {
  const auth = await authorizeAdminRequest(request);
  if (!auth.ok) {
    return authFailureResponse(auth);
  }

  const params = new URL(request.url).searchParams;
  const search = (params.get("search") ?? "").trim().slice(0, MAX_SEARCH_LENGTH);
  const requestedPage = Number.parseInt(params.get("page") ?? "1", 10);
  const page = Number.isFinite(requestedPage) && requestedPage >= 1 ? requestedPage : 1;

  const { data, error } = await getSupabaseServiceClient().rpc("admin_list_users", {
    p_search: search === "" ? null : search,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  });
  if (error) {
    return queryFailed("admin_list_users", error);
  }

  return NextResponse.json(data);
}
