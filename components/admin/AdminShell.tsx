"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { IconMenu2, IconX } from "@tabler/icons-react";
import StandalonePageShell from "@/components/shared/StandalonePageShell";
import GarIqWordmark from "@/components/GarIqWordmark";
import {
  adminFetch,
  clearSession,
  getSession,
  signOutEverywhere,
  subscribeSession,
} from "@/lib/admin/session";
import AdminLoginForm from "./AdminLoginForm";
import AdminSidebar from "./AdminSidebar";

type ShellStatus = "booting" | "signed_out" | "verifying" | "ready" | "error";

const REVOKE_INCOMPLETE_NOTICE =
  "This browser is signed out, but other sessions could not be revoked. Sign in and sign out again.";

type Props = {
  children: ReactNode;
};

/**
 * Console frame. Without a stored session it renders only the login form (no sidebar,
 * no children, so no data fetch). With a session it first confirms admin membership
 * via `GET /api/admin/session`, then renders sidebar + page content.
 */
export default function AdminShell({ children }: Props) {
  const [status, setStatus] = useState<ShellStatus>("booting");
  const [email, setEmail] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [revokeNotice, setRevokeNotice] = useState<string | null>(null);
  const statusRef = useRef<ShellStatus>("booting");

  const updateStatus = useCallback((next: ShellStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const noteRevokeResult = useCallback((revoked: boolean) => {
    setRevokeNotice(revoked ? null : REVOKE_INCOMPLETE_NOTICE);
  }, []);

  const verify = useCallback(async () => {
    if (!getSession()) {
      noteRevokeResult(await signOutEverywhere());
      updateStatus("signed_out");
      return;
    }
    updateStatus("verifying");
    try {
      const response = await adminFetch("/api/admin/session");
      if (response.ok) {
        const body = (await response.json()) as { email?: string };
        setEmail(body.email ?? "");
        updateStatus("ready");
        return;
      }
      if (response.status === 401 || response.status === 403) {
        // 401 already cleared the session inside adminFetch; 403 means access was revoked.
        clearSession();
        updateStatus("signed_out");
        return;
      }
      updateStatus("error");
    } catch {
      // No usable session left (refresh failed) or network failure.
      if (!getSession()) {
        noteRevokeResult(await signOutEverywhere());
        updateStatus("signed_out");
        return;
      }
      updateStatus("error");
    }
  }, [noteRevokeResult, updateStatus]);

  useEffect(() => {
    void verify();
    return subscribeSession(() => {
      if (!getSession()) {
        updateStatus("signed_out");
        return;
      }
      if (statusRef.current !== "ready" && statusRef.current !== "verifying") {
        void verify();
      }
    });
  }, [verify, updateStatus]);

  const handleSignOut = () => {
    setDrawerOpen(false);
    void (async () => {
      noteRevokeResult(await signOutEverywhere());
    })();
  };

  if (status === "booting") {
    return (
      <div
        className="flex min-h-screen items-center justify-center text-sm text-slate-500 dark:text-slate-400"
        aria-busy="true"
      >
        Loading…
      </div>
    );
  }

  if (status === "signed_out") {
    return (
      <StandalonePageShell>
        <AdminLoginForm notice={revokeNotice} />
      </StandalonePageShell>
    );
  }

  if (status === "verifying") {
    return (
      <div
        className="flex min-h-screen items-center justify-center text-sm text-slate-500 dark:text-slate-400"
        aria-busy="true"
      >
        Checking access…
      </div>
    );
  }

  if (status === "error") {
    return (
      <StandalonePageShell>
        <p className="text-base text-slate-700 dark:text-slate-300">
          The admin console could not be reached.
        </p>
        <div className="mt-6 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => void verify()}
            className="min-h-11 rounded-full bg-sky-600 px-6 text-base font-semibold text-white transition hover:bg-sky-500"
          >
            Try again
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="min-h-11 px-4 text-sm font-medium text-slate-600 underline dark:text-slate-400"
          >
            Sign out
          </button>
        </div>
      </StandalonePageShell>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-slate-900">
        <AdminSidebar email={email} onSignOut={handleSignOut} />
      </aside>

      {/* Mobile top bar + drawer */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2 lg:hidden dark:border-slate-800 dark:bg-slate-900">
        <GarIqWordmark size="sm" />
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open navigation"
          className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <IconMenu2 size={24} aria-hidden />
        </button>
      </header>

      {drawerOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setDrawerOpen(false)}
            className="absolute inset-0 bg-slate-950/50"
          />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-xl dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation"
              className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <IconX size={22} aria-hidden />
            </button>
            <AdminSidebar
              email={email}
              onSignOut={handleSignOut}
              onNavigate={() => setDrawerOpen(false)}
            />
          </aside>
        </div>
      ) : null}

      <main className="min-w-0 px-4 py-6 sm:px-6 lg:pl-72 lg:pr-10 lg:py-10">
        <div className="mx-auto w-full max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
