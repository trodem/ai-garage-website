"use client";

import { useState, type FormEvent } from "react";
import { verifyTotp } from "@/lib/admin/mfa";
import type { AdminSession } from "@/lib/admin/session";

type Props = {
  factorId: string;
  /**
   * Confirms the `aal2` session with the server and stores it.
   * Resolves to an error message to show, or `null` on success.
   */
  onVerified: (session: AdminSession) => Promise<string | null>;
  onCancel: () => void;
};

export default function AdminMfaChallengeStep({ factorId, onVerified, onCancel }: Props) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (code.length !== 6) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }

    setSubmitting(true);
    try {
      const session = await verifyTotp({ factorId, code });
      const failure = await onVerified(session);
      if (failure) {
        setError(failure);
        setCode("");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed. Please try again.");
      setCode("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <h1 className="mt-6 text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl dark:text-white">
        Two-factor code
      </h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        Open your authenticator app and enter the 6-digit code for GarIQ Admin.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 flex w-full flex-col gap-4 text-left" noValidate>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800 dark:text-slate-200">
          Code
          <input
            type="text"
            name="totp"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="one-time-code"
            maxLength={6}
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            disabled={submitting}
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-center text-lg tracking-[0.4em] text-slate-950 outline-none focus:border-slate-500 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
          />
        </label>

        {error ? (
          <p role="alert" className="text-center text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={submitting}
          className="min-h-11 rounded-full bg-sky-600 px-4 text-base font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Verifying…" : "Verify"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="min-h-11 px-4 text-sm font-medium text-slate-600 underline dark:text-slate-400"
        >
          Cancel
        </button>
      </form>
    </>
  );
}
