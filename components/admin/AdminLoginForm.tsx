"use client";

import { useRef, useState, type FormEvent } from "react";
import LogoIcon from "@/components/LogoIcon";
import GarIqWordmark from "@/components/GarIqWordmark";
import { signIn, storeSession } from "@/lib/admin/session";
import AdminTurnstile, { type AdminTurnstileHandle } from "./AdminTurnstile";

type Props = {
  /** Called after the session is stored (e.g. navigate on the standalone login page). */
  onSignedIn?: () => void;
};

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

export default function AdminLoginForm({ onSignedIn }: Props) {
  const turnstileConfigured = Boolean(
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim(),
  );
  const turnstileRef = useRef<AdminTurnstileHandle | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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
      const session = await signIn(email.trim(), password, captchaToken);

      // Confirm admin membership (and log admin_sign_in) before storing anything.
      const response = await fetch("/api/admin/session", {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });

      if (response.status === 403) {
        setError(NOT_AUTHORIZED_MESSAGE);
        return;
      }
      if (!response.ok) {
        setError(
          response.status === 500
            ? "The admin console is not configured on the server."
            : "Sign-in could not be confirmed. Please try again.",
        );
        return;
      }

      storeSession(session);
      onSignedIn?.();
    } catch (err) {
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
    </div>
  );
}
