import { NextResponse } from "next/server";
import {
  authFailureResponse,
  authorizeAdminRequest,
  queryFailed,
} from "@/lib/admin/serverAuth";
import {
  ADMIN_USER_FILTERS,
  ADMIN_USER_SORTS,
  type AdminUserFilter,
  type AdminUserSort,
} from "@/lib/admin/types";
export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;
const MAX_SEARCH_LENGTH = 200;

/** Unknown keys are not errors: the database falls back to the default view. */
function readFilter(value: string | null): AdminUserFilter {
  return ADMIN_USER_FILTERS.includes(value as AdminUserFilter)
    ? (value as AdminUserFilter)
    : "all";
}

function readSort(value: string | null): AdminUserSort {
  return ADMIN_USER_SORTS.includes(value as AdminUserSort)
    ? (value as AdminUserSort)
    : "signed_up_desc";
}

export async function GET(request: Request) {
  const auth = await authorizeAdminRequest(request);
  if (!auth.ok) {
    return authFailureResponse(auth);
  }

  const params = new URL(request.url).searchParams;
  const search = (params.get("search") ?? "").trim().slice(0, MAX_SEARCH_LENGTH);
  const requestedPage = Number.parseInt(params.get("page") ?? "1", 10);
  const page = Number.isFinite(requestedPage) && requestedPage >= 1 ? requestedPage : 1;

  const { data, error, status } = await auth.client.rpc("admin_console_list_users", {
    p_search: search === "" ? null : search,
    p_filter: readFilter(params.get("filter")),
    p_sort: readSort(params.get("sort")),
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  });
  if (error) {
    return queryFailed("admin_console_list_users", error, status);
  }

  return NextResponse.json(data);
}
