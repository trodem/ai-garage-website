"use client";

import { useRouter } from "next/navigation";
import AdminLoginForm from "@/components/admin/AdminLoginForm";
import StandalonePageShell from "@/components/shared/StandalonePageShell";

/** Standalone `/admin/login`: login form on the brand canvas, no sidebar. `noindex` comes from the layout. */
export default function AdminLoginPage() {
  const router = useRouter();

  return (
    <StandalonePageShell>
      <AdminLoginForm onSignedIn={() => router.push("/admin")} />
    </StandalonePageShell>
  );
}
