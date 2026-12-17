/** Browser-side console lifetime. The database also rejects a session 12 hours after it was created. */

/** Absolute lifetime from `started_at`. Exact equality is expired. */
export const ABSOLUTE_SECONDS = 12 * 60 * 60;

/** Idle lifetime from `last_active_at`. Exact equality is expired. */
export const IDLE_SECONDS = 30 * 60;

/**
 * True only while both clocks are strictly inside their windows.
 * A missing `started_at` (legacy blob, or a blob with tokens only) is expired.
 */
export function isSessionWithinDeadline(
  timestamps: { started_at?: number; last_active_at?: number },
  nowSeconds: number,
): boolean {
  const startedAt = timestamps.started_at;
  const lastActiveAt = timestamps.last_active_at;
  if (typeof startedAt !== "number" || typeof lastActiveAt !== "number") {
    return false;
  }
  return nowSeconds - startedAt < ABSOLUTE_SECONDS && nowSeconds - lastActiveAt < IDLE_SECONDS;
}
