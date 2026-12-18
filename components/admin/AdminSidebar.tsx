"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  IconHeartbeat,
  IconLayoutDashboard,
  IconLogout,
  IconMail,
  IconShieldCheck,
  IconUsers,
} from "@tabler/icons-react";
import GarIqWordmark from "@/components/GarIqWordmark";

type NavItem = {
  href: string;
  label: string;
  icon: typeof IconUsers;
  /** Active for this path and any child path. */
  matchPrefix: boolean;
};

const NAV_ITEMS: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: IconLayoutDashboard, matchPrefix: false },
  { href: "/admin/users", label: "Users", icon: IconUsers, matchPrefix: true },
  { href: "/admin/emails", label: "Emails", icon: IconMail, matchPrefix: true },
  { href: "/admin/health", label: "Health", icon: IconHeartbeat, matchPrefix: true },
  { href: "/admin/admins", label: "Admins", icon: IconShieldCheck, matchPrefix: true },
];

type Props = {
  email: string;
  onSignOut: () => void;
  /** Closes the mobile drawer after navigating. */
  onNavigate?: () => void;
};

export default function AdminSidebar({ email, onSignOut, onNavigate }: Props) {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col gap-6 p-4">
      <div className="px-2 pt-1">
        <GarIqWordmark size="sm" />
        <p className="mt-1 text-xs font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
          Admin
        </p>
      </div>

      <nav aria-label="Admin" className="flex flex-col gap-1">
        {NAV_ITEMS.map(({ href, label, icon: Icon, matchPrefix }) => {
          const active = matchPrefix
            ? pathname === href || pathname.startsWith(`${href}/`)
            : pathname === href;
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-base font-medium transition ${
                active
                  ? "bg-primary-50 text-primary-700 dark:bg-primary-500/20 dark:text-white"
                  : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <Icon size={20} stroke={1.8} aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
        <p
          className="truncate px-2 text-sm text-slate-600 dark:text-slate-400"
          title={email}
        >
          {email || "Signed in"}
        </p>
        <button
          type="button"
          onClick={onSignOut}
          className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-base font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <IconLogout size={20} stroke={1.8} aria-hidden />
          Sign out
        </button>
      </div>
    </div>
  );
}
