"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin/session";
import { formatDate, formatDateTime, formatNumber } from "@/lib/admin/format";
import type { AdminHealthChecks, AdminHealthFinding, AdminHealthList } from "@/lib/admin/types";

type CheckKey = "trial_window_anomaly" | "period_expired" | "past_due_over_7d" | "trial_missing" | "missing_product_id";

const CHECKS: { key: CheckKey; title: string; hint: string }[] = [
  {
    key: "trial_window_anomaly",
    title: "Trial window anomaly",
    hint: "Trial length is not the 30-day offer (the shape the zero-length-trial bug produced).",
  },
  {
    key: "period_expired",
    title: "Subscription period already over",
    hint: "Still live more than three days after current_period_end: the RevenueCat webhook missed it.",
  },
  {
    key: "past_due_over_7d",
    title: "past_due untouched for a week",
    hint: "A payment retry loop or a lost webhook. Check the subscription in RevenueCat.",
  },
  {
    key: "trial_missing",
    title: "No trial window and no subscription",
    hint: "The account is read-only for a reason nobody can see: the signup trigger never set the trial.",
  },
  {
    key: "missing_product_id",
    title: "Subscription without a product",
    hint: "The row exists but the store product it was bought from was never recorded.",
  },
];

function detail(row: AdminHealthFinding): string {
  if (row.current_period_end) {
    return `period ended ${formatDate(row.current_period_end)}`;
  }
  if (row.updated_at) {
    return `last change ${formatDateTime(row.updated_at)}`;
  }
  if (row.trial_ends_at) {
    return `trial ${formatDate(row.trial_started_at)} → ${formatDate(row.trial_ends_at)}`;
  }
  if (row.plan_key) {
    return `plan ${row.plan_key}`;
  }
  return "";
}

function CheckSection({ title, hint, list }: { title: string; hint: string; list: AdminHealthList }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
        <h2 className="text-base font-semibold tracking-tight text-slate-950 dark:text-white">{title}</h2>
        <span
          className={`inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            list.rows.length === 0
              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
              : "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
          }`}
        >
          {list.rows.length === 0 ? "All clear" : `${formatNumber(list.rows.length)} found`}
        </span>
      </div>
      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{hint}</p>

      {list.rows.length > 0 ? (
        <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
          {list.rows.map((row) => (
            <li key={row.user_id} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <Link
                href={`/admin/users/${row.user_id}`}
                className="min-w-0 break-all text-sm font-medium text-slate-900 hover:underline dark:text-slate-100"
              >
                {row.email}
              </Link>
              <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">{detail(row)}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {list.truncated ? (
        <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
          Showing the first 50 findings for this check.
        </p>
      ) : null}
    </section>
  );
}

export default function AdminHealthView() {
  const [checks, setChecks] = useState<AdminHealthChecks | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await adminFetch("/api/admin/health");
      if (!response.ok) {
        setError(`Could not load the health checks (${response.status}).`);
        return;
      }
      setChecks((await response.json()) as AdminHealthChecks);
    } catch {
      setError("Could not load the health checks.");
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
        Health
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
        Read-only checks on billing and plan consistency. Nothing here changes data: open the user
        or the Supabase table to fix it. Edge Function failures, 429s and webhook errors are visible in
        the Supabase logs, not on this page.
      </p>

      {error ? (
        <div role="alert" className="mt-6 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-300">
          {error}{" "}
          <button type="button" onClick={() => void load()} className="font-semibold underline">
            Retry
          </button>
        </div>
      ) : null}

      {loading && !checks ? (
        <div className="mt-6 space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
          ))}
        </div>
      ) : null}

      {checks ? (
        <>
          <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
            {CHECKS.map((check) => (
              <CheckSection title={check.title} hint={check.hint} list={checks[check.key]} />
            ))}

            <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-semibold tracking-tight text-slate-950 dark:text-white">
                Denied console requests, last 24 hours
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Accounts that tried to reach the console without an active admin row. Count only: the
                actors are not listed here.
              </p>
              <p className="mt-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
                {formatNumber(checks.auth_denied_24h.count)}
              </p>
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
