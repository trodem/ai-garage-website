"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { adminFetch } from "@/lib/admin/session";
import { sendAdminEmail } from "@/lib/admin/sendEmail";
import {
  actionDetail,
  actionLabel,
  formatDate,
  formatDateTime,
  formatNumber,
} from "@/lib/admin/format";
import type { AdminUserDetail } from "@/lib/admin/types";

type Props = {
  userId: string;
};

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm text-slate-900 dark:text-slate-100">{children}</dd>
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-base font-semibold tracking-tight text-slate-950 dark:text-white">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default function AdminUserDetailView({ userId }: Props) {
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [composeOpen, setComposeOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sendSuccess, setSendSuccess] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await adminFetch(`/api/admin/users/${userId}`);
      if (response.status === 404 || response.status === 400) {
        setError("User not found.");
        return;
      }
      if (!response.ok) {
        setError(`Could not load this user (${response.status}).`);
        return;
      }
      setDetail((await response.json()) as AdminUserDetail);
    } catch {
      setError("Could not load this user.");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const recipient = detail?.profile.email ?? null;

  const handleSend = async (event: FormEvent) => {
    event.preventDefault();
    setSendError(null);
    setSendSuccess(null);

    if (!recipient) {
      setSendError("This user has no email address.");
      return;
    }
    if (!subject.trim() || !body.trim()) {
      setSendError("Subject and message are required.");
      return;
    }

    setSending(true);
    const result = await sendAdminEmail({ to: recipient, subject, body });
    setSending(false);

    if (!result.ok) {
      setSendError(result.message);
      return;
    }
    setSendSuccess(`Sent to ${recipient}${result.id ? ` (id ${result.id})` : ""}.`);
    setSubject("");
    setBody("");
    setComposeOpen(false);
    void load(); // refresh the action history
  };

  return (
    <div>
      <Link
        href="/admin/users"
        className="inline-flex min-h-11 items-center text-sm font-medium text-primary-600 hover:underline dark:text-brand-cyan"
      >
        ← All users
      </Link>

      {error ? (
        <div role="alert" className="mt-4 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-300">
          {error}{" "}
          <button type="button" onClick={() => void load()} className="font-semibold underline">
            Retry
          </button>
        </div>
      ) : null}

      {loading && !detail ? (
        <div className="mt-6 space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
          ))}
        </div>
      ) : null}

      {detail ? (
        <>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h1 className="break-words text-[clamp(1.5rem,4vw,2rem)] font-semibold tracking-tight text-slate-950 dark:text-white">
                {detail.profile.full_name || "Unnamed user"}
              </h1>
              <p className="break-all text-sm text-slate-600 dark:text-slate-400">
                {detail.profile.email ?? "No email"}
              </p>
            </div>
            <span
              className={`inline-flex w-fit items-center rounded-full px-3 py-1 text-xs font-semibold ${
                detail.profile.read_only
                  ? "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300"
                  : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
              }`}
            >
              {detail.profile.read_only ? "Read-only" : "Writes enabled"}
            </span>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card title="Identity & status">
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Language">{detail.profile.preferred_language.toUpperCase()}</Field>
                <Field label="Currency">{detail.profile.currency}</Field>
                <Field label="Signed up">{formatDateTime(detail.profile.signed_up_at)}</Field>
                <Field label="Last sign-in">{formatDateTime(detail.profile.last_sign_in_at)}</Field>
                <Field label="Trial started">{formatDate(detail.profile.trial_started_at)}</Field>
                <Field label="Trial ends">{formatDate(detail.profile.trial_ends_at)}</Field>
                <Field label="Subscription">{detail.profile.billing_status ?? "none"}</Field>
                <Field label="Period ends">{formatDate(detail.profile.billing_current_period_end)}</Field>
                <Field label="Plan">{detail.profile.plan_key}</Field>
              </dl>
            </Card>

            <div className="flex flex-col gap-4">
              <Card title="Workspace">
                <dl className="grid grid-cols-2 gap-4">
                  <Field label="Garages">{formatNumber(detail.counts.garages)}</Field>
                  <Field label="Vehicles">{formatNumber(detail.counts.vehicles)}</Field>
                </dl>
              </Card>
              <Card title="AI usage this month">
                <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <Field label="Tokens">{formatNumber(detail.ai_usage.tokens_this_month)}</Field>
                  <Field label="Credits">{formatNumber(detail.ai_usage.credits_this_month)}</Field>
                  <Field label="Requests">{formatNumber(detail.ai_usage.requests_this_month)}</Field>
                </dl>
              </Card>
            </div>
          </div>

          <div className="mt-4">
            <Card title="Send email">
              {sendSuccess ? (
                <p role="status" className="mb-3 text-sm text-emerald-700 dark:text-emerald-300">
                  {sendSuccess}
                </p>
              ) : null}
              {!composeOpen ? (
                <button
                  type="button"
                  onClick={() => {
                    setSendSuccess(null);
                    setComposeOpen(true);
                  }}
                  disabled={!recipient}
                  className="min-h-11 rounded-full bg-sky-600 px-5 text-sm font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Send email
                </button>
              ) : (
                <form onSubmit={handleSend} className="flex flex-col gap-4" noValidate>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    To: <span className="font-medium text-slate-900 dark:text-slate-100">{recipient}</span>
                  </p>
                  <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                    Subject
                    <input
                      type="text"
                      value={subject}
                      maxLength={200}
                      onChange={(e) => setSubject(e.target.value)}
                      disabled={sending}
                      className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-950 outline-none focus:border-slate-500 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                    Message
                    <textarea
                      value={body}
                      maxLength={5000}
                      rows={8}
                      onChange={(e) => setBody(e.target.value)}
                      disabled={sending}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-950 outline-none focus:border-slate-500 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                    />
                  </label>
                  {sendError ? (
                    <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                      {sendError}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="submit"
                      disabled={sending}
                      className="min-h-11 rounded-full bg-sky-600 px-5 text-sm font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {sending ? "Sending…" : "Send"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setComposeOpen(false);
                        setSendError(null);
                      }}
                      disabled={sending}
                      className="min-h-11 rounded-full border border-slate-300 px-5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 disabled:opacity-60 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </Card>
          </div>

          <div className="mt-4">
            <Card title="Action history">
              {detail.actions.length > 0 ? (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {detail.actions.map((row) => (
                    <li key={row.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {actionLabel(row.action)}
                          <span className="font-normal text-slate-500 dark:text-slate-400">
                            {" "}by {row.actor_email ?? "unknown"}
                          </span>
                        </p>
                        {actionDetail(row) ? (
                          <p className="truncate text-sm text-slate-600 dark:text-slate-400">{actionDetail(row)}</p>
                        ) : null}
                      </div>
                      <time className="shrink-0 text-xs text-slate-500 dark:text-slate-400" dateTime={row.created_at}>
                        {formatDateTime(row.created_at)}
                      </time>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500 dark:text-slate-400">No admin actions for this user yet.</p>
              )}
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
