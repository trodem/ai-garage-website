"use client";

import { useCallback, useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin/session";
import { actionDetail, actionLabel, formatDateTime, formatNumber } from "@/lib/admin/format";
import type { AdminDashboardMetrics } from "@/lib/admin/types";

type MetricCard = {
  key: keyof Omit<AdminDashboardMetrics, "recent_actions">;
  label: string;
  hint: string;
  accent: "indigo" | "cyan" | "pink";
};

const METRIC_CARDS: MetricCard[] = [
  { key: "total_users", label: "Total users", hint: "All registered accounts", accent: "indigo" },
  { key: "new_users_30d", label: "New users", hint: "Signed up in the last 30 days", accent: "cyan" },
  { key: "users_in_trial", label: "In trial", hint: "30-day trial running, no subscription", accent: "pink" },
  { key: "active_subscribers", label: "Active subscribers", hint: "Active, trialing or past due", accent: "indigo" },
  { key: "expired_read_only_trials", label: "Expired / read-only", hint: "Trial over, no subscription", accent: "cyan" },
  { key: "ai_tokens_this_month", label: "AI tokens this month", hint: "All users, calendar month (UTC)", accent: "pink" },
];

const ACCENT_CLASSES: Record<MetricCard["accent"], string> = {
  indigo: "border-primary-500/25 bg-primary-50/70 dark:border-primary-500/40 dark:bg-primary-500/10",
  cyan: "border-brand-cyan/30 bg-brand-cyan/10 dark:border-brand-cyan/40 dark:bg-brand-cyan/10",
  pink: "border-brand-pink/25 bg-brand-pink/10 dark:border-brand-pink/40 dark:bg-brand-pink/10",
};

export default function AdminDashboardView() {
  const [metrics, setMetrics] = useState<AdminDashboardMetrics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await adminFetch("/api/admin/dashboard");
      if (!response.ok) {
        setError(`Could not load the dashboard (${response.status}).`);
        return;
      }
      setMetrics((await response.json()) as AdminDashboardMetrics);
    } catch {
      setError("Could not load the dashboard.");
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
        Dashboard
      </h1>

      {error ? (
        <div role="alert" className="mt-6 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-300">
          {error}{" "}
          <button type="button" onClick={() => void load()} className="font-semibold underline">
            Retry
          </button>
        </div>
      ) : null}

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {METRIC_CARDS.map((card) => (
          <div
            key={card.key}
            className={`rounded-2xl border p-5 ${ACCENT_CLASSES[card.accent]}`}
          >
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">{card.label}</p>
            {loading ? (
              <div className="mt-3 h-9 w-24 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-700" />
            ) : (
              <p className="mt-2 text-[clamp(1.75rem,5vw,2.25rem)] font-bold tracking-tight text-slate-950 dark:text-white">
                {metrics ? formatNumber(metrics[card.key]) : "—"}
              </p>
            )}
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{card.hint}</p>
          </div>
        ))}
      </div>

      <section className="mt-10" aria-labelledby="recent-actions-title">
        <h2
          id="recent-actions-title"
          className="text-lg font-semibold tracking-tight text-slate-950 dark:text-white"
        >
          Latest admin actions
        </h2>
        <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {loading ? (
            <div className="space-y-3 p-4">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
              ))}
            </div>
          ) : metrics && metrics.recent_actions.length > 0 ? (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {metrics.recent_actions.map((row) => (
                <li key={row.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {actionLabel(row.action)}
                      <span className="font-normal text-slate-500 dark:text-slate-400">
                        {" "}by {row.actor_email ?? "unknown"}
                      </span>
                    </p>
                    {actionDetail(row) ? (
                      <p className="truncate text-sm text-slate-600 dark:text-slate-400">
                        {actionDetail(row)}
                      </p>
                    ) : null}
                  </div>
                  <time className="shrink-0 text-xs text-slate-500 dark:text-slate-400" dateTime={row.created_at}>
                    {formatDateTime(row.created_at)}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-4 text-sm text-slate-500 dark:text-slate-400">No admin actions yet.</p>
          )}
        </div>
      </section>
    </div>
  );
}
