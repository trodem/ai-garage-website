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
  type AdminUserRow,
  type AdminUserSort,
  type AdminUsersPage,
} from "@/lib/admin/types";
export const dynamic = "force-dynamic";

/** The database caps one list call at 100 rows; export pages through it. */
const BLOCK_SIZE = 100;
const MAX_ROWS = 5000;
const MAX_SEARCH_LENGTH = 200;

const HEADER = [
  "Name",
  "Email",
  "Language",
  "Signed up",
  "Trial ends",
  "Plan",
  "Subscription",
  "Last sign-in",
  "AI tokens (month)",
  "Read-only",
];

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

/** CSV field: quoted when it holds a comma, a quote, a newline or surrounding spaces. */
function csvField(value: string | null | undefined): string {
  const text = value ?? "";
  if (/[",\r\n]/.test(text) || text !== text.trim()) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function csvRow(row: AdminUserRow): string {
  return [
    csvField(row.full_name),
    csvField(row.email),
    csvField(row.preferred_language),
    csvField(row.signed_up_at),
    csvField(row.trial_ends_at),
    csvField(row.plan_key),
    csvField(row.subscription_status ?? "none"),
    csvField(row.last_sign_in_at),
    csvField(String(row.ai_tokens_this_month)),
    csvField(row.read_only ? "yes" : "no"),
  ].join(",");
}

export async function GET(request: Request) {
  const auth = await authorizeAdminRequest(request);
  if (!auth.ok) {
    return authFailureResponse(auth);
  }

  const params = new URL(request.url).searchParams;
  const search = (params.get("search") ?? "").trim().slice(0, MAX_SEARCH_LENGTH);
  const filter = readFilter(params.get("filter"));
  const sort = readSort(params.get("sort"));

  const lines: string[] = [HEADER.join(",")];
  let fetched = 0;
  let total = 0;

  while (fetched < MAX_ROWS) {
    const { data, error, status } = await auth.client.rpc("admin_console_list_users", {
      p_search: search === "" ? null : search,
      p_filter: filter,
      p_sort: sort,
      p_limit: BLOCK_SIZE,
      p_offset: fetched,
    });
    if (error) {
      return queryFailed("admin_console_list_users", error, status);
    }

    const page = (data ?? { total: 0, rows: [] }) as AdminUsersPage;
    total = page.total;
    if (page.rows.length === 0) {
      break;
    }
    for (const row of page.rows) {
      lines.push(csvRow(row));
      fetched += 1;
      if (fetched >= MAX_ROWS) {
        break;
      }
    }
    if (fetched >= total) {
      break;
    }
  }

  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(`${lines.join("\r\n")}\r\n`, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="gariq-users-${date}.csv"`,
      // The console reads this to tell the owner the file stops at the cap.
      "X-Export-Rows": String(fetched),
      "X-Export-Total": String(total),
      "X-Export-Truncated": fetched < total ? "1" : "0",
    },
  });
}
