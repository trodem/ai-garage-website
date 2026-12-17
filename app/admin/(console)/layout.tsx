import type { ReactNode } from "react";
import AdminShell from "@/components/admin/AdminShell";

/**
 * Signed-in console frame. The `(console)` group does not change the URL.
 * This layout stays mounted across Dashboard, Users, Emails, and user detail.
 */
export default function AdminConsoleLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
