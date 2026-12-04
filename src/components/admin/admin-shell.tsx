"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  FileText,
  Settings,
  ShieldCheck,
  LogOut,
  Package,
  ShoppingCart,
  BarChart3,
  Wallet,
  RotateCcw,
} from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/card";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  upcoming?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/cms", label: "Typed CMS", icon: FileText },
  { href: "/admin/catalog", label: "Catalog", icon: Package },
  { href: "/admin/wallets", label: "Wallets", icon: Wallet },
  { href: "/admin/orders", label: "Orders", icon: ShoppingCart },
  { href: "/admin/returns", label: "Returns", icon: RotateCcw },
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3, upcoming: true },
  { href: "/admin/settings", label: "Settings & 2FA", icon: Settings },
  { href: "/admin/audit-logs", label: "Audit Logs", icon: ShieldCheck },
];

export function AdminShell({
  user,
  children,
}: {
  user: { name: string; email: string; roleName: string; totpEnabled: boolean };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = React.useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await adminFetch("/api/admin/auth/logout", { method: "POST" });
      router.push("/admin/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-zinc-50">
      <aside className="flex w-64 flex-col border-r border-zinc-200 bg-white">
        <div className="flex h-14 items-center justify-between border-b border-zinc-100 px-5">
          <Link href="/admin" className="text-sm font-semibold tracking-tight text-zinc-950">
            Headless Engine
          </Link>
          <Badge variant="secondary">v1</Badge>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);

            if (item.upcoming) {
              return (
                <div
                  key={item.href}
                  className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-zinc-400"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </span>
                  <span className="text-[10px] uppercase tracking-wider">Soon</span>
                </div>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition",
                  active
                    ? "bg-zinc-900 text-white"
                    : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-zinc-100 p-3">
          <div className="mb-2 rounded-lg bg-zinc-50 px-3 py-2">
            <p className="truncate text-xs font-semibold text-zinc-900">{user.name}</p>
            <p className="truncate text-[11px] text-zinc-500">{user.email}</p>
            <div className="mt-1.5 flex items-center gap-1.5">
              <Badge variant="secondary" className="text-[10px]">
                {user.roleName}
              </Badge>
              {user.totpEnabled ? (
                <Badge variant="success" className="text-[10px]">
                  2FA On
                </Badge>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            disabled={loggingOut}
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-zinc-600 transition hover:bg-red-50 hover:text-red-700 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            {loggingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto p-6 lg:p-8">{children}</main>
    </div>
  );
}
