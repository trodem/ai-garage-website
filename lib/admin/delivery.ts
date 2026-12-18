/**
 * Resend delivery status for the emails the console sent (ADR-119 follow-up, brief
 * admin-email-delivery). No webhook, no table: the console asks Resend about the `resend_id`
 * it already stored in `admin_actions.metadata` and shows the answer as it is.
 */

/** Events Resend reports in `GET /emails/{id}` → `last_event`. Unknown values render as "—". */
export const RESEND_DELIVERY_EVENTS = [
  "scheduled",
  "queued",
  "sent",
  "delivery_delayed",
  "delivered",
  "complained",
  "bounced",
  "opened",
  "clicked",
  "failed",
] as const;

export type ResendDeliveryEvent = (typeof RESEND_DELIVERY_EVENTS)[number];

/** One request per refresh: more ids than this would fan out into too many provider calls. */
export const DELIVERY_MAX_IDS = 25;

/** Resend ids are UUID v4-shaped; anything else is not worth a provider call. */
const RESEND_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isResendEmailId(value: string): boolean {
  return RESEND_ID_PATTERN.test(value);
}

/** Maps a raw `last_event` to a known event, or `null` when Resend said something we do not render. */
export function normalizeDeliveryEvent(value: unknown): ResendDeliveryEvent | null {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  return (RESEND_DELIVERY_EVENTS as readonly string[]).includes(normalized)
    ? (normalized as ResendDeliveryEvent)
    : null;
}

/** Badge text; `null` (unknown, 404, provider error) renders as "—", never as a fake status. */
export function deliveryLabel(event: ResendDeliveryEvent | null): string {
  if (!event) {
    return "—";
  }
  return event
    .split("_")
    .map((part, index) => (index === 0 ? part.charAt(0).toUpperCase() + part.slice(1) : part))
    .join(" ");
}

/** Events worth a warning colour: the message did not reach the recipient as hoped. */
export function isDeliveryProblem(event: ResendDeliveryEvent | null): boolean {
  return event === "bounced" || event === "complained" || event === "failed" || event === "delivery_delayed";
}
