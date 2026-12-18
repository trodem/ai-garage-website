"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { adminFetch } from "@/lib/admin/session";
import { sendAdminEmail } from "@/lib/admin/sendEmail";
import { formatDateTime } from "@/lib/admin/format";
import {
  DELIVERY_MAX_IDS,
  deliveryLabel,
  isDeliveryProblem,
  normalizeDeliveryEvent,
} from "@/lib/admin/delivery";
import type { AdminActionRow, AdminActionsList, AdminUserRow, AdminUsersPage } from "@/lib/admin/types";

type DeliveryStatus = { last_event: string | null; error: string | null };

const SEARCH_DEBOUNCE_MS = 300;

type Recipient = { email: string; name: string };

/**
 * Delivery badge for one history row: unknown / provider error renders "—" with the reason in a
 * tooltip, never a made-up status (the console never claims more than Resend told it).
 */
function renderDeliveryCell(
  row: AdminActionRow,
  delivery: Record<string, DeliveryStatus> | null,
): ReactNode {
  const id = typeof row.metadata.resend_id === "string" ? row.metadata.resend_id : "";
  if (!delivery || id === "" || !(id in delivery)) {
    return <span className="text-slate-400 dark:text-slate-500">—</span>;
  }
  const status = delivery[id];
  const event = normalizeDeliveryEvent(status.last_event);
  if (!event) {
    return (
      <span className="text-slate-400 dark:text-slate-500" title={status.error ?? "unknown"}>
        —
      </span>
    );
  }
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
        isDeliveryProblem(event)
          ? "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300"
          : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
      }`}
    >
      {deliveryLabel(event)}
    </span>
  );
}

export default function AdminEmailsView() {
  // Recipient picker
  const [recipientQuery, setRecipientQuery] = useState("");
  const [suggestions, setSuggestions] = useState<AdminUserRow[]>([]);
  const [searching, setSearching] = useState(false);
  const [recipient, setRecipient] = useState<Recipient | null>(null);

  // Compose
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sendSuccess, setSendSuccess] = useState<string | null>(null);

  // History
  const [history, setHistory] = useState<AdminActionRow[] | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(true);

  // Delivery status is fetched on demand, never stored: Resend stays the only source (ADR follow-up).
  const [delivery, setDelivery] = useState<Record<string, DeliveryStatus> | null>(null);
  const [deliveryLoading, setDeliveryLoading] = useState(false);
  const [deliveryError, setDeliveryError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const response = await adminFetch("/api/admin/emails");
      if (!response.ok) {
        setHistoryError(`Could not load the email history (${response.status}).`);
        return;
      }
      setHistory(((await response.json()) as AdminActionsList).rows);
    } catch {
      setHistoryError("Could not load the email history.");
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  // Debounced user search for the picker (skipped once a recipient is chosen).
  useEffect(() => {
    const term = recipientQuery.trim();
    if (recipient || term.length < 2) {
      setSuggestions([]);
      return;
    }

    const controller = new AbortController();
    const handle = window.setTimeout(() => {
      setSearching(true);
      void (async () => {
        try {
          const query = new URLSearchParams({ search: term, page: "1" });
          const response = await adminFetch(`/api/admin/users?${query.toString()}`, {
            signal: controller.signal,
          });
          if (response.ok) {
            setSuggestions(((await response.json()) as AdminUsersPage).rows);
          } else {
            setSuggestions([]);
          }
        } catch {
          if (!controller.signal.aborted) {
            setSuggestions([]);
          }
        } finally {
          if (!controller.signal.aborted) {
            setSearching(false);
          }
        }
      })();
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(handle);
      controller.abort();
    };
  }, [recipientQuery, recipient]);

  const refreshDelivery = async () => {
    const ids = Array.from(
      new Set(
        (history ?? [])
          .map((row) => row.metadata.resend_id)
          .filter((value): value is string => typeof value === "string" && value.trim() !== ""),
      ),
    ).slice(0, DELIVERY_MAX_IDS);

    if (ids.length === 0) {
      setDeliveryError("No stored Resend ids yet: send an email first.");
      return;
    }

    setDeliveryLoading(true);
    setDeliveryError(null);
    try {
      const response = await adminFetch("/api/admin/emails/delivery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      if (!response.ok) {
        setDeliveryError(
          response.status === 503
            ? "Delivery check unavailable: RESEND_API_KEY is not configured."
            : `Could not read the delivery status (${response.status}).`,
        );
        return;
      }
      const payload = (await response.json()) as { statuses: Record<string, DeliveryStatus> };
      setDelivery(payload.statuses);
    } catch {
      setDeliveryError("Could not read the delivery status.");
    } finally {
      setDeliveryLoading(false);
    }
  };

  const handleSend = async (event: FormEvent) => {
    event.preventDefault();
    setSendError(null);
    setSendSuccess(null);

    if (!recipient) {
      setSendError("Choose a recipient first.");
      return;
    }
    if (!subject.trim() || !body.trim()) {
      setSendError("Subject and message are required.");
      return;
    }

    setSending(true);
    const result = await sendAdminEmail({ to: recipient.email, subject, body });
    setSending(false);

    if (!result.ok) {
      setSendError(result.message);
      return;
    }
    setSendSuccess(`Sent to ${recipient.email}${result.id ? ` (id ${result.id})` : ""}.`);
    setSubject("");
    setBody("");
    void loadHistory();
  };

  return (
    <div>
      <h1 className="text-[clamp(1.5rem,4vw,2rem)] font-semibold tracking-tight text-slate-950 dark:text-white">
        Emails
      </h1>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900" aria-labelledby="compose-title">
        <h2 id="compose-title" className="text-base font-semibold tracking-tight text-slate-950 dark:text-white">
          Send an email to one user
        </h2>

        <form onSubmit={handleSend} className="mt-4 flex max-w-2xl flex-col gap-4" noValidate>
          <div className="relative flex flex-col gap-1.5 text-sm font-medium text-slate-800 dark:text-slate-200">
            <label htmlFor="admin-email-recipient">Recipient</label>
            {recipient ? (
              <div className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-slate-300 bg-slate-50 px-3 dark:border-slate-600 dark:bg-slate-800">
                <span className="min-w-0 truncate text-base text-slate-950 dark:text-white">
                  {recipient.name ? `${recipient.name} · ` : ""}
                  {recipient.email}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setRecipient(null);
                    setRecipientQuery("");
                  }}
                  disabled={sending}
                  className="shrink-0 text-sm font-semibold text-primary-600 hover:underline dark:text-brand-cyan"
                >
                  Change
                </button>
              </div>
            ) : (
              <>
                <input
                  id="admin-email-recipient"
                  type="search"
                  autoComplete="off"
                  value={recipientQuery}
                  onChange={(e) => setRecipientQuery(e.target.value)}
                  placeholder="Search a user by email or name"
                  className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-950 outline-none focus:border-slate-500 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                />
                {recipientQuery.trim().length >= 2 ? (
                  <ul
                    role="listbox"
                    aria-label="Matching users"
                    className="max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
                  >
                    {searching ? (
                      <li className="px-3 py-2 text-sm font-normal text-slate-500 dark:text-slate-400">Searching…</li>
                    ) : suggestions.length === 0 ? (
                      <li className="px-3 py-2 text-sm font-normal text-slate-500 dark:text-slate-400">No users found.</li>
                    ) : (
                      suggestions
                        .filter((user) => user.email)
                        .map((user) => (
                          <li key={user.user_id} role="option" aria-selected={false}>
                            <button
                              type="button"
                              onClick={() => {
                                setRecipient({ email: user.email as string, name: user.full_name });
                                setSuggestions([]);
                              }}
                              className="flex min-h-11 w-full flex-col items-start justify-center px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{user.full_name || "Unnamed user"}</span>
                              <span className="text-xs font-normal text-slate-600 dark:text-slate-400">{user.email}</span>
                            </button>
                          </li>
                        ))
                    )}
                  </ul>
                ) : null}
              </>
            )}
          </div>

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
          {sendSuccess ? (
            <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">
              {sendSuccess}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={sending}
            className="min-h-11 w-fit rounded-full bg-sky-600 px-6 text-base font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {sending ? "Sending…" : "Send email"}
          </button>
        </form>
      </section>

      <section className="mt-10" aria-labelledby="history-title">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 id="history-title" className="text-lg font-semibold tracking-tight text-slate-950 dark:text-white">
            Sent emails
          </h2>
          <button
            type="button"
            onClick={() => void refreshDelivery()}
            disabled={deliveryLoading || historyLoading}
            className="min-h-11 w-fit rounded-full border border-slate-300 px-4 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {deliveryLoading ? "Reading status…" : "Refresh status"}
          </button>
        </div>

        {deliveryError ? (
          <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
            {deliveryError}
          </p>
        ) : null}

        {historyError ? (
          <div role="alert" className="mt-3 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-300">
            {historyError}{" "}
            <button type="button" onClick={() => void loadHistory()} className="font-semibold underline">
              Retry
            </button>
          </div>
        ) : null}

        <div className="mt-3 overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Recipient</th>
                <th scope="col" className="px-4 py-3 font-semibold">Subject</th>
                <th scope="col" className="px-4 py-3 font-semibold">Sent by</th>
                <th scope="col" className="px-4 py-3 font-semibold">Sent at</th>
                <th scope="col" className="px-4 py-3 font-semibold">Delivery</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {historyLoading && !history ? (
                [0, 1, 2].map((i) => (
                  <tr key={i}>
                    <td colSpan={5} className="px-4 py-3">
                      <div className="h-6 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
                    </td>
                  </tr>
                ))
              ) : history && history.length > 0 ? (
                history.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-3 text-slate-900 dark:text-slate-100">
                      {typeof row.metadata.to === "string" ? row.metadata.to : row.target_email ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                      {typeof row.metadata.subject === "string" ? row.metadata.subject : "—"}
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{row.actor_email ?? "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700 dark:text-slate-300">{formatDateTime(row.created_at)}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {renderDeliveryCell(row, delivery)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                    No emails sent yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
