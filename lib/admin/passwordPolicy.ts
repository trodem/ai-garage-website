/**
 * Password policy for the dedicated admin account only (ADR-116).
 * Supabase password rules are project-wide and are NOT changed; this validator is run by
 * `scripts/admin-account.mts` at creation / rotation. It cannot run at login time.
 *
 * Pure and import-free on purpose (unit-tested with `node --test`).
 */

export const ADMIN_PASSWORD_MIN_LENGTH = 14;
/** bcrypt (GoTrue) ignores everything after 72 bytes, so longer input is rejected. */
export const ADMIN_PASSWORD_MAX_BYTES = 72;

export type AdminPasswordCheck =
  | { ok: true }
  | { ok: false; problems: string[] };

function emailLocalPart(email: string | undefined): string {
  const at = email?.indexOf("@") ?? -1;
  return email && at > 0 ? email.slice(0, at).toLowerCase() : "";
}

export function validateAdminPassword(
  password: string,
  email?: string,
): AdminPasswordCheck {
  const problems: string[] = [];

  if ([...password].length < ADMIN_PASSWORD_MIN_LENGTH) {
    problems.push(`must have at least ${ADMIN_PASSWORD_MIN_LENGTH} characters`);
  }
  if (new TextEncoder().encode(password).length > ADMIN_PASSWORD_MAX_BYTES) {
    problems.push(`must be at most ${ADMIN_PASSWORD_MAX_BYTES} bytes`);
  }
  if (!/[a-z]/.test(password)) {
    problems.push("must have a lowercase letter");
  }
  if (!/[A-Z]/.test(password)) {
    problems.push("must have an uppercase letter");
  }
  if (!/[0-9]/.test(password)) {
    problems.push("must have a digit");
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    problems.push("must have a symbol (any non-alphanumeric character)");
  }

  const local = emailLocalPart(email);
  if (local.length >= 4 && password.toLowerCase().includes(local)) {
    problems.push("must not contain the email name");
  }

  return problems.length === 0 ? { ok: true } : { ok: false, problems };
}
