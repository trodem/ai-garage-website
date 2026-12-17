/** Console abuse limits (ADR-116). Plain constants so server routes and tests share them. */

/**
 * Max email sends per admin within a rolling hour.
 * The literal 20 is enforced in SQL by `admin_console_reserve_email_send`
 * (sent rows plus unexpired reservations). This constant stays aligned with that cap.
 */
export const ADMIN_EMAIL_HOURLY_CAP = 20;

/** `Retry-After` (seconds) returned with the email-cap 429. */
export const ADMIN_EMAIL_RETRY_AFTER_SECONDS = 3600;
