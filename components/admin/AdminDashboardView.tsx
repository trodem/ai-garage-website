"use client";

import { useCallback, useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin/session";
import { actionDetail, actionLabel, formatDateTime, formatNumber } from "@/lib/admin/format";
import type { AdminDashboardMetrics, AdminMrrEstimate } from "@/lib/admin/types";

type MetricKey =
  | "total_users"
  | "new_users_30d"
  | "users_in_trial"
  | "active_subscribers"
  | "expired_read_only_trials"
  | "ai_tokens_this_month";

type MetricCard = {
  key: MetricKey;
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

function percent(rate: number | null): string {
  return rate === null ? "—" : `${(rate * 100).toFixed(1)} %`;
}

function mrrLabel(mrr: AdminMrrEstimate): string {
  if (!mrr.configured || mrr.amount_chf === null) {
    return "Price not configured";
  }
  return `CHF ${mrr.amount_chf.toFixed(2)}`;
}

/**
 * Twelve CSS bars, no chart dependency (ADR-119). Height is proportional to the series max;
 * the value is printed under the bar so the page is readable without hovering.
 */
function BarSeries({
  title,
  hint,
  items,
  format,
}: {
  title: string;
  hint: string;
  items: { month: string; value: number }[];
  format: (n: number) => string;
}) {
  const max = items.reduce((acc, item) => Math.max(acc, item.value), 0);
  const total = items.reduce((acc, item) => acc + item.value, 0);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
        <h2 className="text-base font-semibold tracking-tight text-slate-950 dark:text-white">{title}</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {hint} · {format(total)} total
        </p>
      </div>
      <div className="mt-4 flex items-end gap-1.5">
        {items.map((item) => {
          const count = item.value;
          const height = max === 0 ? 4 : Math.max(4, Math.round((count / max) * 88));
          return (
            <div key={item.month} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <div
                className="w-full rounded-t bg-primary-500/80 dark:bg-primary-500"
                style={{ height }}
                aria-hidden
              />
              <span className="text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                {format(count)}
              </span>
              <span className="text-[10px] text-slate-400 dark:text-slate-500">{item.month.slice(2)}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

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

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Trial → paid</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
            {metrics ? percent(metrics.trial_conversion.rate) : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {metrics
              ? `${formatNumber(metrics.trial_conversion.converted)} of ${formatNumber(metrics.trial_conversion.eligible)} accounts whose trial ended`
              : "Accounts whose trial ended and now hold a subscription"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Churn, last 30 days (proxy)</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
            {metrics ? formatNumber(metrics.churn_30d.count) : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Cancellations and expiries seen on the subscription snapshot; resubscribing inside the window counts once
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Monthly revenue (estimate)</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
            {metrics ? mrrLabel(metrics.mrr_estimate) : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {metrics && metrics.mrr_estimate.configured
              ? `${formatNumber(metrics.mrr_estimate.monthly)} monthly + ${formatNumber(metrics.mrr_estimate.yearly)} yearly actives. The store price is the real one (RevenueCat).`
              : "Fill price_chf_month and price_chf_year on plan_catalog to see a number. The store price is the real one (RevenueCat)."}
          </p>
        </div>
      </div>

      {metrics ? (
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <BarSeries
            title="Signups per month"
            hint="Last 12 months"
            items={metrics.signups_by_month.map((m) => ({ month: m.month, value: m.count }))}
            format={formatNumber}
          />
          <BarSeries
            title="AI tokens per month"
            hint={`${formatNumber(metrics.ai_by_month.reduce((acc, m) => acc + m.requests, 0))} requests`}
            items={metrics.ai_by_month.map((m) => ({ month: m.month, value: m.tokens }))}
            format={formatNumber}
          />
        </div>
      ) : null}

      {metrics && metrics.ai_by_month.some((m) => m.credits > 0) ? (
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          AI credits this month: {formatNumber(metrics.ai_by_month[metrics.ai_by_month.length - 1]?.credits ?? 0)}
        </p>
      ) : null}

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
