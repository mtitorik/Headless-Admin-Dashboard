"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import {
  Activity,
  BarChart3,
  Bell,
  ChevronDown,
  FileText,
  FolderTree,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Percent,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Star,
  Sun,
  Wallet,
  X,
} from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { cn } from "@/lib/utils";
import { AdminHealthTracker } from "@/components/admin/admin-health-tracker";
import { CommandPalette } from "@/components/admin/command-palette";
import { PageTransition } from "@/components/admin/page-transition";
import { ToastProvider } from "@/components/admin/toast";

interface NavItem {
  href: string;
  matchPath: string;
  matchTabs?: string[];
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeKey?: "unbookedOrders" | "pendingReturns" | "pendingReviews";
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: "Workspace",
    items: [
      {
        href: "/admin",
        matchPath: "/admin",
        label: "Overview",
        icon: LayoutDashboard,
      },
      {
        href: "/admin/orders",
        matchPath: "/admin/orders",
        label: "Orders",
        icon: ShoppingCart,
        badgeKey: "unbookedOrders",
      },
      {
        href: "/admin/returns",
        matchPath: "/admin/returns",
        label: "Returns & Exchanges",
        icon: RotateCcw,
        badgeKey: "pendingReturns",
      },
    ],
  },
  {
    title: "Merchandising",
    items: [
      {
        href: "/admin/catalog?tab=products",
        matchPath: "/admin/catalog",
        matchTabs: ["products", "bulk", ""],
        label: "Products & Variants",
        icon: Package,
      },
      {
        href: "/admin/catalog?tab=categories",
        matchPath: "/admin/catalog",
        matchTabs: ["categories", "brands"],
        label: "Categories & Brands",
        icon: FolderTree,
      },
      {
        href: "/admin/collections",
        matchPath: "/admin/collections",
        label: "Collections",
        icon: Layers,
      },
      {
        href: "/admin/catalog?tab=reviews",
        matchPath: "/admin/catalog",
        matchTabs: ["reviews"],
        label: "Reviews",
        icon: Star,
        badgeKey: "pendingReviews",
      },
    ],
  },
  {
    title: "Growth & Content",
    items: [
      {
        href: "/admin/offers",
        matchPath: "/admin/offers",
        label: "Offers & Coupons",
        icon: Percent,
      },
      {
        href: "/admin/wallets",
        matchPath: "/admin/wallets",
        label: "Customers & Wallets",
        icon: Wallet,
      },
      {
        href: "/admin/cms",
        matchPath: "/admin/cms",
        label: "Storefront CMS",
        icon: FileText,
      },
      {
        href: "/admin/analytics",
        matchPath: "/admin/analytics",
        label: "Analytics & Profit",
        icon: BarChart3,
      },
    ],
  },
  {
    title: "System",
    items: [
      {
        href: "/admin/health",
        matchPath: "/admin/health",
        label: "Site Health",
        icon: Activity,
      },
      {
        href: "/admin/settings",
        matchPath: "/admin/settings",
        label: "Store Settings",
        icon: Settings,
      },
      {
        href: "/admin/audit-logs",
        matchPath: "/admin/audit-logs",
        label: "Staff & Audit Log",
        icon: ShieldCheck,
      },
    ],
  },
];

const PAGE_TITLES: Record<string, string> = {
  "/admin": "Overview",
  "/admin/orders": "Orders",
  "/admin/returns": "Returns",
  "/admin/catalog": "Catalog",
  "/admin/collections": "Collections",
  "/admin/offers": "Offers & Coupons",
  "/admin/coupons": "Offers & Coupons",
  "/admin/wallets": "Wallets",
  "/admin/cms": "CMS",
  "/admin/analytics": "Analytics",
  "/admin/health": "Site Health",
  "/admin/settings": "Settings",
  "/admin/audit-logs": "Audit Log",
};

export function AdminShell({
  user,
  storeName = "Headless Commerce",
  liveCounts = {
    unbookedOrders: 0,
    pendingReturns: 0,
    pendingReviews: 0,
    lowStockVariants: 0,
    activeStockLocks: 0,
  },
  children,
}: {
  user: { name: string; email: string; roleName: string; totpEnabled: boolean };
  storeName?: string;
  liveCounts?: {
    unbookedOrders: number;
    pendingReturns: number;
    pendingReviews: number;
    lowStockVariants?: number;
    activeStockLocks: number;
  };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentTab = searchParams.get("tab") ?? "";
  const router = useRouter();

  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [darkMode, setDarkMode] = React.useState(false);
  const [cmdOpen, setCmdOpen] = React.useState(false);
  const [bellOpen, setBellOpen] = React.useState(false);
  const [profileOpen, setProfileOpen] = React.useState(false);
  const [loggingOut, setLoggingOut] = React.useState(false);

  const userInitials = React.useMemo(() => {
    const parts = user.name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase();
    }
    return user.name.slice(0, 2).toUpperCase();
  }, [user.name]);

  const totalAlerts =
    liveCounts.unbookedOrders +
    liveCounts.pendingReturns +
    liveCounts.pendingReviews +
    (liveCounts.lowStockVariants ?? 0);

  React.useEffect(() => {
    const saved = window.localStorage.getItem("admin_theme_mode");
    if (saved === "dark") setDarkMode(true);
  }, []);

  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setBellOpen(false);
        setProfileOpen(false);
        setMobileOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function toggleDarkMode() {
    setDarkMode((prev) => {
      const next = !prev;
      window.localStorage.setItem("admin_theme_mode", next ? "dark" : "light");
      return next;
    });
  }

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

  const pageTitle = PAGE_TITLES[pathname] ?? "Admin Workspace";

  function renderSidebarContent(isMobile = false) {
    const isCollapsed = collapsed && !isMobile;

    return (
      <div className="flex h-full flex-col">
        {/* Brand Header */}
        <div className="flex h-[60px] items-center justify-between border-b border-border px-4">
          {!isCollapsed ? (
            <Link
              href="/admin"
              onClick={() => setMobileOpen(false)}
              className="flex min-w-0 items-center gap-2"
            >
              <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">
                {storeName.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold tracking-tight text-foreground">
                  {storeName}
                </p>
                <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  Single-Tenant
                </p>
              </div>
            </Link>
          ) : (
            <Link
              href="/admin"
              className="mx-auto flex size-8 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-foreground"
            >
              {storeName.slice(0, 1).toUpperCase()}
            </Link>
          )}

          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
            >
              <X className="size-4" />
            </button>
          ) : !isCollapsed ? (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              title="Collapse sidebar"
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
            >
              <PanelLeftClose className="size-4" />
            </button>
          ) : null}
        </div>

        {/* Grouped Navigation */}
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1">
              {!isCollapsed ? (
                <p className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.title}
                </p>
              ) : null}
              {group.items.map((item) => {
                const Icon = item.icon;
                const active =
                  item.matchPath === "/admin"
                    ? pathname === "/admin"
                    : item.matchTabs
                      ? pathname === item.matchPath &&
                        item.matchTabs.includes(currentTab)
                      : pathname === item.matchPath;
                const badgeVal = item.badgeKey ? liveCounts[item.badgeKey] : 0;

                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    title={isCollapsed ? item.label : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "group relative flex items-center justify-between rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors duration-150",
                      active
                        ? "text-primary-foreground dark:text-foreground"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground dark:hover:bg-white/[0.04]",
                      isCollapsed && "justify-center px-0"
                    )}
                  >
                    {active ? (
                      <motion.span
                        layoutId={
                          isMobile
                            ? "admin-sidebar-active-mobile"
                            : "admin-sidebar-active-desktop"
                        }
                        transition={{ type: "spring", stiffness: 460, damping: 36 }}
                        className="absolute inset-0 rounded-xl bg-primary shadow-2xs dark:bg-white/[0.09] dark:ring-1 dark:ring-white/[0.12] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                      />
                    ) : null}
                    <span className="relative z-10 flex items-center gap-2.5 truncate">
                      <Icon className="size-4 shrink-0 transition-transform duration-150 group-hover:scale-105" />
                      {!isCollapsed ? (
                        <span className="truncate">{item.label}</span>
                      ) : null}
                    </span>
                    {!isCollapsed && badgeVal > 0 ? (
                      <span
                        className={cn(
                          "relative z-10 rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums",
                          active
                            ? "bg-primary-foreground/20 text-primary-foreground dark:bg-amber-400/20 dark:text-amber-300"
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        )}
                      >
                        {badgeVal}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Collapsed-only Expand Control */}
        {isCollapsed ? (
          <div className="border-t border-border p-3">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              title="Expand sidebar"
              className="mx-auto flex size-9 cursor-pointer items-center justify-center rounded-xl text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <PanelLeftOpen className="size-4" />
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <ToastProvider>
      <div
        className={cn(
          "admin-theme admin-canvas flex min-h-screen",
          darkMode && "admin-dark"
        )}
      >
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden shrink-0 border-r border-border bg-card transition-[width] duration-200 lg:block",
          collapsed ? "w-[68px]" : "w-[248px]"
        )}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      <AnimatePresence>
        {mobileOpen ? (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-zinc-950/40 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 h-full w-[264px] border-r border-border bg-card shadow-2xl"
            >
              {renderSidebarContent(true)}
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Frosted Top Utility Bar (60px) */}
        <header className="admin-glass sticky top-0 z-30 flex h-[60px] items-center justify-between gap-3 border-b border-border px-4 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground lg:hidden cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="size-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="hidden sm:inline">Admin</span>
              <span className="hidden sm:inline">/</span>
              <span className="text-sm font-semibold tracking-tight text-foreground">
                {pageTitle}
              </span>
            </div>
          </div>

          {/* Center Cmd+K Search Trigger Pill */}
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            className="hidden max-w-md flex-1 items-center justify-between gap-3 rounded-full border border-border bg-card/80 px-3.5 py-1.5 text-xs text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground md:flex cursor-pointer"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="size-3.5 shrink-0" />
              <span className="truncate">
                Search order #, phone, SKU, or customer...
              </span>
            </span>
            <kbd className="rounded-md border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              ⌘K
            </kbd>
          </button>

          {/* Right Quick Actions (Mobile Search + Theme Toggle + Activity Bell + Profile) */}
          <div className="relative flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="rounded-full border border-border bg-card p-2 text-muted-foreground hover:text-foreground md:hidden cursor-pointer"
              aria-label="Search"
            >
              <Search className="size-4" />
            </button>

            {/* Compact Switch-Only Dark / Light Mode Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={darkMode}
              aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              onClick={toggleDarkMode}
              className={cn(
                "relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border border-border p-0.5 transition-colors",
                darkMode ? "bg-secondary" : "bg-secondary/80"
              )}
            >
              <span
                className={cn(
                  "flex size-5.5 items-center justify-center rounded-full bg-card shadow-xs transition-transform duration-200",
                  darkMode ? "translate-x-5" : "translate-x-0"
                )}
              >
                {darkMode ? (
                  <Moon className="size-3 text-foreground" />
                ) : (
                  <Sun className="size-3 text-amber-500" />
                )}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setProfileOpen(false);
                setBellOpen((prev) => !prev);
              }}
              aria-label="Activity & Alerts"
              className="relative rounded-full border border-border bg-card p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
            >
              <Bell className="size-4" />
              {totalAlerts > 0 ? (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                  {totalAlerts > 99 ? "99+" : totalAlerts}
                </span>
              ) : null}
            </button>

            {/* User Profile Pill & Dropdown */}
            <button
              type="button"
              onClick={() => {
                setBellOpen(false);
                setProfileOpen((prev) => !prev);
              }}
              aria-label="Account menu"
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-border bg-card py-1 pr-2.5 pl-1 transition-colors hover:bg-secondary"
            >
              <span className="flex size-7 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">
                {userInitials}
              </span>
              <span className="hidden max-w-[110px] truncate text-xs font-medium text-foreground sm:inline">
                {user.name}
              </span>
              <ChevronDown className="size-3.5 text-muted-foreground" />
            </button>

            <AnimatePresence>
              {profileOpen ? (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setProfileOpen(false)}
                  />
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96, y: -4 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: -4 }}
                    transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute top-11 right-0 z-50 w-64 origin-top-right overflow-hidden rounded-xl border border-border bg-card shadow-xl"
                  >
                    <div className="border-b border-border px-3.5 py-3">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {user.name}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {user.email}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-foreground">
                          {user.roleName}
                        </span>
                        {user.totpEnabled ? (
                          <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                            2FA On
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="p-1.5 text-xs">
                      <Link
                        href="/admin/settings"
                        onClick={() => setProfileOpen(false)}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-foreground transition-colors hover:bg-secondary"
                      >
                        <Settings className="size-3.5 text-muted-foreground" />
                        <span>Store Settings &amp; 2FA</span>
                      </Link>
                      <button
                        type="button"
                        disabled={loggingOut}
                        onClick={() => {
                          setProfileOpen(false);
                          void handleLogout();
                        }}
                        className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-rose-600 transition-colors hover:bg-rose-500/10 dark:text-rose-400"
                      >
                        <LogOut className="size-3.5" />
                        <span>{loggingOut ? "Signing out..." : "Sign out"}</span>
                      </button>
                    </div>
                  </motion.div>
                </>
              ) : null}
            </AnimatePresence>

            <AnimatePresence>
              {bellOpen ? (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setBellOpen(false)}
                  />
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96, y: -4 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: -4 }}
                    transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute top-11 right-0 z-50 w-72 origin-top-right overflow-hidden rounded-xl border border-border bg-card shadow-xl"
                  >
                    <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
                      <span className="text-xs font-semibold text-foreground">
                        Action Queue
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                        {totalAlerts} pending
                      </span>
                    </div>
                    <div className="divide-y divide-border/70 text-xs">
                      {[
                        {
                          label: "Pending / Unbooked Orders",
                          count: liveCounts.unbookedOrders,
                          href: "/admin/orders?status=confirmed",
                        },
                        {
                          label: "Pending Return Reviews",
                          count: liveCounts.pendingReturns,
                          href: "/admin/returns",
                        },
                        {
                          label: "Pending Product Reviews",
                          count: liveCounts.pendingReviews,
                          href: "/admin/catalog?tab=reviews",
                        },
                        {
                          label: "Low Stock Variants",
                          count: liveCounts.lowStockVariants ?? 0,
                          href: "/admin/catalog?tab=products&low_stock=1",
                        },
                      ].map((alert) => (
                        <Link
                          key={alert.label}
                          href={alert.href}
                          onClick={() => setBellOpen(false)}
                          className="flex items-center justify-between px-3.5 py-2.5 transition-colors hover:bg-secondary/60"
                        >
                          <span className="text-foreground">{alert.label}</span>
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums",
                              alert.count > 0
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                : "bg-secondary text-muted-foreground"
                            )}
                          >
                            {alert.count}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </motion.div>
                </>
              ) : null}
            </AnimatePresence>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">
          <PageTransition>{children}</PageTransition>
        </main>
      </div>

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        onToggleTheme={toggleDarkMode}
      />
      <AdminHealthTracker />
      </div>
    </ToastProvider>
    </MotionConfig>
  );
}
