"use client";

import { useCallback, useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin/session";
import { formatDate, formatDateTime, formatNumber } from "@/lib/admin/format";
import type { AdminAdminsList } from "@/lib/admin/types";

export default function AdminAdminsView() {
  const [data, setData] = useState<AdminAdminsList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await adminFetch("/api/admin/admins");
      if (!response.ok) {
        setError(`Could not load the admins (${response.status}).`);
        return;
      }
      setData((await response.json()) as AdminAdminsList);
    } catch {
      setError("Could not load the admins.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <h1 className="text-[clamp(1.5rem,4vw,2rem)] font-semibold tracking-tight text-slate-950 dark:text-white">
        Admins
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
        Who can open this console. Read-only: admins are added and revoked in the Supabase table
        editor on <code>platform_admins</code>, and a revoked row keeps its date here instead of
        disappearing.
      </p>

      {error ? (
        <div role="alert" className="mt-6 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-300">
          {error}{" "}
          <button type="button" onClick={() => void load()} className="font-semibold underline">
            Retry
          </button>
        </div>
      ) : null}

      <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full min-w-[44rem] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Email</th>
              <th scope="col" className="px-4 py-3 font-semibold">Note</th>
              <th scope="col" className="px-4 py-3 font-semibold">Added by</th>
              <th scope="col" className="px-4 py-3 font-semibold">Added</th>
              <th scope="col" className="px-4 py-3 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading && !data
              ? [0, 1, 2].map((i) => (
                  <tr key={i}>
                    <td colSpan={5} className="px-4 py-3">
                      <div className="h-6 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
                    </td>
                  </tr>
                ))
              : data && data.rows.length > 0
                ? data.rows.map((row) => (
                    <tr key={row.user_id}>
                      <td className="px-4 py-3 break-all font-medium text-slate-900 dark:text-slate-100">
                        {row.email}
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{row.note ?? "—"}</td>
                      <td className="px-4 py-3 break-all text-xs text-slate-600 dark:text-slate-400">
                        {row.added_by ?? "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700 dark:text-slate-300">
                        {formatDateTime(row.created_at)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {row.revoked_at ? (
                          <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-500/20 dark:text-red-300">
                            Revoked {formatDate(row.revoked_at)}
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                            Active
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                : (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                        {loading ? "Loading…" : "No admins yet: add your account in the Supabase table editor."}
                      </td>
                    </tr>
                  )}
          </tbody>
        </table>
      </div>

      <p className="mt-4 text-sm text-slate-600 dark:text-slate-400" aria-live="polite">
        {data
          ? `${formatNumber(data.rows.length)} rows shown of ${formatNumber(data.total)}${
              data.truncated ? " (the list is capped, the rest stays in the table editor)" : ""
            }`
          : ""}
      </p>
    </div>
  );
}
