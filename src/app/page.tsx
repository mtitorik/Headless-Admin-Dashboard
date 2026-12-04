import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center px-6 py-16 text-center">
      <span className="rounded-full border border-zinc-200 bg-white px-3 py-1 text-xs font-medium text-zinc-600 shadow-xs">
        Phase 2 — Auth, Media &amp; Typed CMS Active
      </span>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-zinc-950">
        Headless Single-Tenant E-Commerce Engine
      </h1>
      <p className="mt-3 max-w-xl text-sm text-zinc-600">
        Unified Next.js App Router admin dashboard and detached storefront REST API
        backed by PostgreSQL and Drizzle ORM.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/api/health"
          className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800"
        >
          Check API Health
        </Link>
        <Link
          href="/admin"
          className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 transition hover:bg-zinc-100"
        >
          Open Admin Dashboard
        </Link>
      </div>
    </main>
  );
}
