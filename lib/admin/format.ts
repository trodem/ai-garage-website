import type { AdminActionRow } from "./types";

const dateTimeFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
});
const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });
const numberFormat = new Intl.NumberFormat("en-US");

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateTimeFormat.format(date);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateFormat.format(date);
}

export function formatNumber(value: number | null | undefined): string {
  return numberFormat.format(value ?? 0);
}

const ACTION_LABELS: Record<string, string> = {
  admin_sign_in: "Admin signed in",
  email_sent: "Email sent",
  admin_auth_denied: "Access denied",
};

export function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

/** One-line detail for an action row (email recipient + subject, target user, …). */
export function actionDetail(row: AdminActionRow): string {
  if (row.action === "email_sent") {
    const to = typeof row.metadata.to === "string" ? row.metadata.to : row.target_email;
    const subject = typeof row.metadata.subject === "string" ? row.metadata.subject : "";
    return [to, subject].filter(Boolean).join(" — ");
  }
  return row.target_email ?? "";
}
