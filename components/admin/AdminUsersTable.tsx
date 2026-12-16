"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin/session";
import { formatDate, formatDateTime, formatNumber } from "@/lib/admin/format";
import type { AdminUsersPage } from "@/lib/admin/types";

const PAGE_SIZE = 25;
const SEARCH_DEBOUNCE_MS = 300;

const COLUMNS = [
  "Name",
  "Email",
  "Language",
  "Signed up",
  "Trial ends",
  "Subscription",
  "Last sign-in",
  "AI tokens (month)",
] as const;

export default function AdminUsersTable() {
  const router = useRouter();
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdminUsersPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  // Debounce the typed search; a new search always restarts at page 1.
  useEffect(() => {
    const handle = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const query = new URLSearchParams({ page: String(page) });
    if (search) {
      query.set("search", search);
    }

    void (async () => {
      try {
        const response = await adminFetch(`/api/admin/users?${query.toString()}`, {
          signal: controller.signal,
        });
        if (!response.ok) {
          setError(`Could not load users (${response.status}).`);
          return;
        }
        setData((await response.json()) as AdminUsersPage);
      } catch {
        if (controller.signal.aborted) {
          return;
        }
        setError("Could not load users.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    })();

    return () => controller.abort();
  }, [page, search, reloadToken]);

  const total = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const firstRow = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const lastRow = Math.min(page * PAGE_SIZE, total);

  return (
    <div>
      <h1 className="text-[clamp(1.5rem,4vw,2rem)] font-semibold tracking-tight text-slate-950 dark:text-white">
        Users
      </h1>

      <label className="mt-6 flex max-w-md flex-col gap-1.5 text-sm font-medium text-slate-800 dark:text-slate-200">
        Search by email or name
        <input
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="e.g. mario@…"
          className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-950 outline-none focus:border-slate-500 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
        />
      </label>

      {error ? (
        <div role="alert" className="mt-6 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-300">
          {error}{" "}
          <button type="button" onClick={() => setReloadToken((n) => n + 1)} className="font-semibold underline">
            Retry
          </button>
        </div>
      ) : null}

      <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full min-w-[56rem] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
            <tr>
              {COLUMNS.map((column) => (
                <th key={column} scope="col" className="px-4 py-3 font-semibold">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading && !data
              ? [0, 1, 2, 3, 4].map((i) => (
                  <tr key={i}>
                    <td colSpan={COLUMNS.length} className="px-4 py-3">
                      <div className="h-6 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
                    </td>
                  </tr>
                ))
              : data && data.rows.length > 0
                ? data.rows.map((row) => (
                    <tr
                      key={row.user_id}
                      onClick={() => router.push(`/admin/users/${row.user_id}`)}
                      className={`cursor-pointer transition hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                        loading ? "opacity-60" : ""
                      }`}
                    >
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                        <Link
                          href={`/admin/users/${row.user_id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="hover:underline"
                        >
                          {row.full_name || "—"}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{row.email ?? "—"}</td>
                      <td className="px-4 py-3 uppercase text-slate-700 dark:text-slate-300">{row.preferred_language}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700 dark:text-slate-300">{formatDate(row.signed_up_at)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700 dark:text-slate-300">{formatDate(row.trial_ends_at)}</td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{row.subscription_status ?? "none"}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700 dark:text-slate-300">{formatDateTime(row.last_sign_in_at)}</td>
                      <td className="px-4 py-3 tabular-nums text-slate-700 dark:text-slate-300">{formatNumber(row.ai_tokens_this_month)}</td>
                    </tr>
                  ))
                : (
                    <tr>
                      <td colSpan={COLUMNS.length} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                        {search ? "No users match this search." : "No users yet."}
                      </td>
                    </tr>
                  )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-600 dark:text-slate-400" aria-live="polite">
          {total === 0 ? "0 users" : `${formatNumber(firstRow)}–${formatNumber(lastRow)} of ${formatNumber(total)} users`}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1 || loading}
            className="min-h-11 rounded-full border border-slate-300 px-4 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Previous
          </button>
          <span className="text-sm text-slate-600 dark:text-slate-400">
            Page {page} of {pageCount}
          </span>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
            disabled={page >= pageCount || loading}
            className="min-h-11 rounded-full border border-slate-300 px-4 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
