import Link from "next/link";
import { count } from "drizzle-orm";
import { db } from "@/db";
import {
  auditLogs,
  banners,
  heroSlides,
  navigationMenus,
  slugRedirects,
  staticPages,
} from "@/db/schema";
import { getStoreSettings } from "@/modules/cms/cms.service";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function AdminOverviewPage() {
  const [
    settings,
    menuCount,
    slideCount,
    bannerCount,
    pageCount,
    redirectCount,
    auditCount,
  ] = await Promise.all([
    getStoreSettings(),
    db.select({ value: count() }).from(navigationMenus),
    db.select({ value: count() }).from(heroSlides),
    db.select({ value: count() }).from(banners),
    db.select({ value: count() }).from(staticPages),
    db.select({ value: count() }).from(slugRedirects),
    db.select({ value: count() }).from(auditLogs),
  ]);

  const stats = [
    { label: "Navigation Menus", value: menuCount[0]?.value ?? 0, href: "/admin/cms" },
    { label: "Hero Slides", value: slideCount[0]?.value ?? 0, href: "/admin/cms" },
    { label: "Banners", value: bannerCount[0]?.value ?? 0, href: "/admin/cms" },
    { label: "Static Pages", value: pageCount[0]?.value ?? 0, href: "/admin/cms" },
    { label: "301 Redirects", value: redirectCount[0]?.value ?? 0, href: "/admin/cms" },
    { label: "Audit Log Entries", value: auditCount[0]?.value ?? 0, href: "/admin/audit-logs" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-950">
            {settings.storeName} — Admin Overview
          </h1>
          <p className="text-sm text-zinc-500">
            All 6 phases active: Auth/2FA, Sharp Media, Typed CMS, Catalog/Variants, Phone Wallets, Checkout Reservations, Fulfillment/Returns, and Net Profit Analytics.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="success">Currency: {settings.currencyCode} ({settings.currencySymbol})</Badge>
          <Badge variant="secondary">Reservation: {settings.stockReservationMinutes}m</Badge>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map((stat) => (
          <Link key={stat.label} href={stat.href}>
            <Card className="transition hover:border-zinc-300">
              <CardHeader className="border-b-0 pb-1">
                <CardTitle className="text-xs font-medium text-zinc-500">
                  {stat.label}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <p className="text-2xl font-semibold text-zinc-950">{stat.value}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Public Storefront CMS Endpoints</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs text-zinc-600">
          <p>
            <code className="rounded bg-zinc-100 px-1.5 py-0.5 text-zinc-900">
              GET /api/v1/cms
            </code>{" "}
            — Menus, scheduled active hero slides &amp; banners, public store config (requires{" "}
            <code>x-api-key</code>).
          </p>
          <p>
            <code className="rounded bg-zinc-100 px-1.5 py-0.5 text-zinc-900">
              GET /api/v1/cms/pages/:slug
            </code>{" "}
            — Published static page or 301 redirect target if slug changed.
          </p>
          <p>
            <code className="rounded bg-zinc-100 px-1.5 py-0.5 text-zinc-900">
              GET /api/v1/cms/redirects?entity_type=page&amp;old_slug=...
            </code>{" "}
            — SEO 301 redirect lookup.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
