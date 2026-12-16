/** Console abuse limits (ADR-116). Plain constants so server routes and tests share them. */

/** At most one `admin_auth_denied` row per actor within this window. */
export const DENIAL_DEDUPE_MINUTES = 15;

/** Max `email_sent` actions per admin within a rolling hour. */
export const ADMIN_EMAIL_HOURLY_CAP = 20;

/** `Retry-After` (seconds) returned with the email-cap 429. */
export const ADMIN_EMAIL_RETRY_AFTER_SECONDS = 3600;
