import { getSupabaseBrowserClient } from "@/lib/supabaseBrowserClient";
import type { AdminSession } from "./session";

/**
 * Browser-side TOTP helpers for the admin login (ADR-116).
 * The password step leaves an `aal1` session in the Supabase client's MEMORY only
 * (`persistSession: false`); nothing here writes to localStorage. Only the `aal2` session
 * returned by {@link verifyTotp} may be stored, after the server accepted it.
 */

export type MfaStatus = "enrolled" | "not_enrolled" | "forbidden";

export interface TotpEnrollment {
  factorId: string;
  /** SVG data URI of the QR code (rendered as an <img>). */
  qrCode: string;
  /** Manual-entry secret for authenticator apps that cannot scan. */
  secret: string;
}

const ENROLLMENT_DISABLED_MESSAGE =
  "TOTP enrollment is switched off on the project. Enable it in Supabase → Authentication → Multi-Factor.";

/** Message shown for a wrong or expired code. */
export const INVALID_CODE_MESSAGE = "Invalid code. Check your authenticator app and try again.";

/**
 * Asks the server whether this (aal1) password session belongs to an ACTIVE admin and,
 * if so, whether a verified TOTP factor already exists.
 */
export async function getMfaStatus(accessToken: string): Promise<MfaStatus> {
  const response = await fetch("/api/admin/mfa/status", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (response.status === 403 || response.status === 401) {
    return "forbidden";
  }
  if (!response.ok) {
    throw new Error(
      response.status === 500
        ? "The admin console is not configured on the server."
        : "Sign-in could not be confirmed. Please try again.",
    );
  }
  const body = (await response.json()) as { enrolled?: boolean };
  return body.enrolled ? "enrolled" : "not_enrolled";
}

/** Id of the verified TOTP factor of the signed-in user, or `null`. */
export async function getVerifiedTotpFactorId(): Promise<string | null> {
  const { data, error } = await getSupabaseBrowserClient().auth.mfa.listFactors();
  if (error) {
    throw error;
  }
  return data.totp[0]?.id ?? null;
}

/**
 * Starts the one-time enrollment. A leftover UNVERIFIED factor (abandoned earlier attempt)
 * would block a new enrollment with the same friendly name, so those are removed first.
 */
export async function startEnrollment(): Promise<TotpEnrollment> {
  const supabase = getSupabaseBrowserClient();

  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
  if (listError) {
    throw listError;
  }
  for (const factor of factors.all) {
    if (factor.factor_type === "totp" && factor.status === "unverified") {
      await supabase.auth.mfa.unenroll({ factorId: factor.id });
    }
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "GarIQ Admin",
    issuer: "GarIQ Admin",
  });
  if (error) {
    if (error.message.toLowerCase().includes("disabled")) {
      throw new Error(ENROLLMENT_DISABLED_MESSAGE);
    }
    throw error;
  }

  return {
    factorId: data.id,
    qrCode: data.totp.qr_code,
    secret: data.totp.secret,
  };
}

/**
 * Challenges and verifies a 6-digit code. On success the Supabase client holds an `aal2`
 * session, which is returned WITHOUT being stored (the caller confirms it with
 * `POST /api/admin/session` first).
 */
export async function verifyTotp(input: {
  factorId: string;
  code: string;
}): Promise<AdminSession> {
  const supabase = getSupabaseBrowserClient();
  const { data, error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: input.factorId,
    code: input.code.trim(),
  });
  if (error) {
    const lower = error.message.toLowerCase();
    if (lower.includes("invalid") || lower.includes("expired") || lower.includes("verification")) {
      throw new Error(INVALID_CODE_MESSAGE);
    }
    throw error;
  }

  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Math.floor(Date.now() / 1000) + data.expires_in,
  };
}

/**
 * Drops the in-memory `aal1` password session (Cancel / back out of the MFA step).
 * Best effort: a network failure must never keep the login form stuck.
 */
export async function abandonPasswordSession(): Promise<void> {
  try {
    await getSupabaseBrowserClient().auth.signOut({ scope: "local" });
  } catch {
    // The session lives in memory only; leaving the page discards it anyway.
  }
}
