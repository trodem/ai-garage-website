/**
 * Reads the Supabase Auth assurance level (`aal`) and the authentication methods (`amr`)
 * from an access token.
 *
 * Pure and import-free on purpose (unit-tested with `node --test`).
 * SAFE ONLY AFTER `auth.getUser(token)` accepted that exact string: the JWT payload is
 * decoded here WITHOUT re-verifying the signature, because GoTrue just validated it
 * (and rejected tokens of revoked sessions).
 */

export type AuthAal = "aal1" | "aal2";

export interface AuthAssurance {
  aal: AuthAal | null;
  /** `true` when the session's `amr` list contains a TOTP authentication. */
  hasTotp: boolean;
}

const EMPTY: AuthAssurance = { aal: null, hasTotp: false };

function decodeBase64Url(segment: string): string {
  const base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  return atob(padded);
}

function readPayload(token: string): Record<string, unknown> | null {
  const parts = token.split(".");
  if (parts.length !== 3 || parts[1] === "") {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(decodeBase64Url(parts[1]));
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function amrHasTotp(amr: unknown): boolean {
  if (!Array.isArray(amr)) {
    return false;
  }
  return amr.some((entry) => {
    if (typeof entry === "string") {
      return entry === "totp";
    }
    if (typeof entry === "object" && entry !== null) {
      return (entry as Record<string, unknown>).method === "totp";
    }
    return false;
  });
}

/** Never throws: a malformed token yields `{ aal: null, hasTotp: false }`. */
export function readAuthAssurance(token: string): AuthAssurance {
  const payload = readPayload(token);
  if (!payload) {
    return EMPTY;
  }
  const aal =
    payload.aal === "aal1" || payload.aal === "aal2" ? payload.aal : null;
  return { aal, hasTotp: amrHasTotp(payload.amr) };
}

/** Console data requires a second factor that was actually used for this session. */
export function meetsAal2(assurance: AuthAssurance): boolean {
  return assurance.aal === "aal2" && assurance.hasTotp;
}
