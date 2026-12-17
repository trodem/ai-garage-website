"use client";

import { useRef, useState, type FormEvent } from "react";
import LogoIcon from "@/components/LogoIcon";
import GarIqWordmark from "@/components/GarIqWordmark";
import {
  abandonPasswordSession,
  getMfaStatus,
  getVerifiedTotpFactorId,
  startEnrollment,
  type TotpEnrollment,
} from "@/lib/admin/mfa";
import { signIn, storeSession, type AdminSession } from "@/lib/admin/session";
import AdminMfaChallengeStep from "./AdminMfaChallengeStep";
import AdminMfaEnrollStep from "./AdminMfaEnrollStep";
import AdminTurnstile, { type AdminTurnstileHandle } from "./AdminTurnstile";

type Props = {
  /** Called after the session is stored (e.g. navigate on the standalone login page). */
  onSignedIn?: () => void;
  /** Shown when this browser signed out but other sessions could not be revoked. */
  notice?: string | null;
};

type Step =
  | { kind: "credentials" }
  | { kind: "challenge"; factorId: string }
  | { kind: "enroll"; enrollment: TotpEnrollment };

const NOT_AUTHORIZED_MESSAGE = "Not authorized";

function describeSignInError(err: unknown): string {
  const message = err instanceof Error ? err.message : "";
  const lower = message.toLowerCase();
  if (lower.includes("captcha")) {
    return "Captcha verification failed. Please try again.";
  }
  if (lower.includes("invalid login credentials")) {
    return "Invalid email or password.";
  }
  if (lower.includes("fetch") || lower.includes("network")) {
    return "Network error. Check your connection and try again.";
  }
  return message || "Sign-in failed. Please try again.";
}

/**
 * Two-step console login (ADR-116):
 * 1. email + password + Turnstile -> an `aal1` session held in memory only;
 * 2. the server confirms the user is an ACTIVE admin, then either the TOTP code step or the
 *    one-time enrollment step runs;
 * 3. only the resulting `aal2` session is confirmed by `POST /api/admin/session` and stored.
 */
export default function AdminLoginForm({ onSignedIn, notice }: Props) {
  const turnstileConfigured = Boolean(
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim(),
  );
  const turnstileRef = useRef<AdminTurnstileHandle | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState<Step>({ kind: "credentials" });

  /** Confirms the `aal2` session with the server, then stores it. Returns an error message or `null`. */
  const completeSignIn = async (session: AdminSession): Promise<string | null> => {
    const response = await fetch("/api/admin/session", {
      method: "POST",
      headers: { Authorization: `Bearer ${session.access_token}` },
    });

    if (response.status === 403) {
      await abandonPasswordSession();
      return NOT_AUTHORIZED_MESSAGE;
    }
    if (!response.ok) {
      return response.status === 500
        ? "The admin console is not configured on the server."
        : "Sign-in could not be confirmed. Please try again.";
    }

    storeSession(session);
    onSignedIn?.();
    return null;
  };

  const backToCredentials = () => {
    void abandonPasswordSession();
    setStep({ kind: "credentials" });
    setError(null);
    setCaptchaToken(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    if (!captchaToken) {
      setError("Complete the captcha check first.");
      return;
    }

    setSubmitting(true);
    try {
      const passwordSession = await signIn(email.trim(), password, captchaToken);

      // The server decides who may continue (active admin) and which MFA step applies.
      const status = await getMfaStatus(passwordSession.access_token);
      if (status === "forbidden") {
        await abandonPasswordSession();
        setError(NOT_AUTHORIZED_MESSAGE);
        return;
      }

      setPassword("");
      if (status === "enrolled") {
        const factorId = await getVerifiedTotpFactorId();
        if (!factorId) {
          await abandonPasswordSession();
          setError("Two-factor setup is incomplete. Contact the account owner.");
          return;
        }
        setStep({ kind: "challenge", factorId });
        return;
      }

      const enrollment = await startEnrollment();
      setStep({ kind: "enroll", enrollment });
    } catch (err) {
      await abandonPasswordSession();
      setError(describeSignInError(err));
    } finally {
      // Turnstile tokens are single-use: always request a fresh one.
      turnstileRef.current?.reset();
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col items-center px-4 py-10 text-center sm:py-16">
      <div className="flex flex-col items-center gap-3 sm:gap-4">
        <LogoIcon className="h-16 w-16 sm:h-20 sm:w-20" />
        <GarIqWordmark size="sm" />
      </div>

      {notice ? (
        <p role="alert" className="mt-6 text-sm text-red-600 dark:text-red-400">
          {notice}
        </p>
      ) : null}

      {step.kind === "challenge" ? (
        <AdminMfaChallengeStep
          factorId={step.factorId}
          onVerified={completeSignIn}
          onCancel={backToCredentials}
        />
      ) : step.kind === "enroll" ? (
        <AdminMfaEnrollStep
          enrollment={step.enrollment}
          onVerified={completeSignIn}
          onCancel={backToCredentials}
        />
      ) : (
        <>
          <h1 className="mt-6 text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl dark:text-white">
            Admin sign in
          </h1>

          {turnstileConfigured ? (
            <form
              onSubmit={handleSubmit}
              className="mt-6 flex w-full flex-col gap-4 text-left"
              noValidate
            >
              <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                Email
                <input
                  type="email"
                  name="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={submitting}
                  className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-950 outline-none focus:border-slate-500 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                Password
                <input
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                  className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-950 outline-none focus:border-slate-500 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                />
              </label>

              <AdminTurnstile ref={turnstileRef} onToken={setCaptchaToken} />

              {error ? (
                <p
                  role="alert"
                  className="text-center text-sm text-red-600 dark:text-red-400"
                >
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className="min-h-11 rounded-full bg-sky-600 px-4 text-base font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? "Signing in…" : "Sign in"}
              </button>
            </form>
          ) : (
            <div className="mt-6 w-full">
              <AdminTurnstile onToken={setCaptchaToken} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
