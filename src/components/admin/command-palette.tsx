"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  Package,
  Search,
  ShoppingCart,
  Wallet,
  X,
} from "lucide-react";
import { adminFetch } from "@/lib/admin-client";

interface SearchResultPayload {
  orders: Array<{
    id: string;
    orderNumber: string;
    customerName: string;
    customerPhone: string;
    orderStatus: string;
    totalAmount: string;
  }>;
  products: Array<{
    id: string;
    title: string;
    slug: string;
    sku: string;
    price: string;
  }>;
  wallets: Array<{
    id: string;
    phone: string;
    creditBalance: string;
    coinBalance: number;
  }>;
}

const QUICK_LINKS = [
  { label: "+ Create Manual Order", href: "/admin/orders?new=1" },
  { label: "+ Add New Product", href: "/admin/catalog?tab=products&new=1" },
  { label: "Command Center Overview", href: "/admin" },
  { label: "Orders & Dispatch", href: "/admin/orders" },
  { label: "Returns & Exchanges", href: "/admin/returns" },
  { label: "Products & Variants", href: "/admin/catalog?tab=products" },
  { label: "Categories & Brands", href: "/admin/catalog?tab=categories" },
  { label: "Collections & Badges", href: "/admin/collections" },
  { label: "Offers & Coupons", href: "/admin/offers" },
  { label: "Phone-Linked Wallets", href: "/admin/wallets" },
  { label: "Storefront CMS", href: "/admin/cms" },
  { label: "Analytics & Net Profit", href: "/admin/analytics" },
  { label: "Site Health & Live Monitor", href: "/admin/health" },
  { label: "Store Settings & 2FA", href: "/admin/settings" },
  { label: "Audit Log", href: "/admin/audit-logs" },
];

export function CommandPalette({
  open,
  onClose,
  onToggleTheme,
}: {
  open: boolean;
  onClose: () => void;
  onToggleTheme?: () => void;
}) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<SearchResultPayload | null>(null);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  React.useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults(null);
      return;
    }

    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const data = await adminFetch<SearchResultPayload>(
          `/api/admin/search?q=${encodeURIComponent(trimmed)}`
        );
        setResults(data);
      } catch {
        setResults(null);
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => window.clearTimeout(timer);
  }, [open, query]);

  function navigate(href: string) {
    onClose();
    setQuery("");
    router.push(href);
  }

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-20">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-zinc-950/40 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="admin-glass relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-border shadow-2xl"
          >
            <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
              <Search className="size-4 text-muted-foreground" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search order #, normalized phone, SKU, or jump to page..."
                className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-3 text-xs space-y-4">
              {loading ? (
                <p className="px-2 py-4 text-center text-muted-foreground">
                  Searching workspace...
                </p>
              ) : results ? (
                <>
                  {results.orders.length > 0 ? (
                    <div className="space-y-1">
                      <p className="px-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        Orders
                      </p>
                      {results.orders.map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => navigate(`/admin/orders?q=${encodeURIComponent(o.orderNumber)}`)}
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-secondary cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <ShoppingCart className="size-3.5 text-muted-foreground" />
                            <span className="font-mono font-semibold text-foreground">
                              {o.orderNumber}
                            </span>
                            <span className="text-muted-foreground">
                              {o.customerName} ({o.customerPhone})
                            </span>
                          </span>
                          <span className="font-medium tabular-nums text-foreground">
                            ৳{o.totalAmount}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {results.products.length > 0 ? (
                    <div className="space-y-1">
                      <p className="px-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        Products &amp; SKUs
                      </p>
                      {results.products.map((p) => (
                        <button
                          key={p.sku}
                          type="button"
                          onClick={() =>
                            navigate(
                              `/admin/catalog?tab=products&q=${encodeURIComponent(p.sku)}`
                            )
                          }
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-secondary cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <Package className="size-3.5 text-muted-foreground" />
                            <span className="font-medium text-foreground">
                              {p.title}
                            </span>
                            <span className="font-mono text-muted-foreground">
                              {p.sku}
                            </span>
                          </span>
                          <span className="tabular-nums text-foreground">
                            ৳{p.price}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {results.wallets.length > 0 ? (
                    <div className="space-y-1">
                      <p className="px-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        Phone Wallets
                      </p>
                      {results.wallets.map((w) => (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() =>
                            navigate(`/admin/wallets?phone=${encodeURIComponent(w.phone)}`)
                          }
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-secondary cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <Wallet className="size-3.5 text-muted-foreground" />
                            <span className="font-mono font-medium text-foreground">
                              {w.phone}
                            </span>
                          </span>
                          <span className="tabular-nums text-muted-foreground">
                            ৳{w.creditBalance} · {w.coinBalance} coins
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {results.orders.length === 0 &&
                  results.products.length === 0 &&
                  results.wallets.length === 0 ? (
                    <p className="px-2 py-4 text-center text-muted-foreground">
                      No matching orders, SKUs, or phone wallets found.
                    </p>
                  ) : null}
                </>
              ) : (
                <div className="space-y-1">
                  <p className="px-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Quick Navigation
                  </p>
                  {QUICK_LINKS.map((link) => (
                    <button
                      key={link.href}
                      type="button"
                      onClick={() => navigate(link.href)}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-foreground hover:bg-secondary cursor-pointer"
                    >
                      <span>{link.label}</span>
                      <ArrowRight className="size-3.5 text-muted-foreground" />
                    </button>
                  ))}
                  {onToggleTheme ? (
                    <button
                      type="button"
                      onClick={() => {
                        onToggleTheme();
                        onClose();
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-foreground hover:bg-secondary cursor-pointer"
                    >
                      <span>Toggle Light / Dark Theme</span>
                      <ArrowRight className="size-3.5 text-muted-foreground" />
                    </button>
                  ) : null}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
