"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Coins, Search, UserCheck, Wallet } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { BentoGrid } from "@/components/admin/bento-grid";
import { KpiBentoCard } from "@/components/admin/kpi-bento-card";
import { StatusBadge } from "@/components/admin/status-badge";

interface WalletRow {
  id: string;
  phone: string;
  customerId: string | null;
  creditBalance: string;
  coinBalance: number;
  updatedAt: string;
}

interface WalletLookupDetail {
  phone: string;
  creditBalance: string;
  coinBalance: number;
  lifetimeOrderCount: number;
  customer: {
    id: string;
    name: string;
    email: string | null;
    riskFlag: string;
    isVerified: boolean;
  } | null;
  transactions: Array<{
    id: string;
    currencyType: "credit" | "coin";
    deltaAmount: string;
    balanceAfter: string;
    reasonType: string;
    referenceId: string | null;
    note: string | null;
    createdAt: string;
  }>;
}

export default function AdminWalletsPage() {
  const searchParams = useSearchParams();
  const urlPhone = searchParams.get("phone") ?? "";
  const [wallets, setWallets] = React.useState<WalletRow[]>([]);
  const [lookupPhone, setLookupPhone] = React.useState("");
  const [selectedWallet, setSelectedWallet] =
    React.useState<WalletLookupDetail | null>(null);
  const [lookingUp, setLookingUp] = React.useState(false);

  const [phone, setPhone] = React.useState("");
  const [currencyType, setCurrencyType] = React.useState<"credit" | "coin">(
    "credit"
  );
  const [deltaAmount, setDeltaAmount] = React.useState("100");
  const [note, setNote] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try {
      setWallets(await adminFetch<WalletRow[]>("/api/admin/wallets"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load wallets");
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const inspectPhone = React.useCallback(async (rawPhone: string) => {
    if (!rawPhone.trim()) return;
    setLookingUp(true);
    setError(null);
    try {
      const detail = await adminFetch<WalletLookupDetail>(
        `/api/admin/wallets/${encodeURIComponent(rawPhone.trim())}`
      );
      setSelectedWallet(detail);
      setPhone(detail.phone);
      setLookupPhone(detail.phone);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lookup failed");
    } finally {
      setLookingUp(false);
    }
  }, []);

  React.useEffect(() => {
    if (urlPhone.trim()) {
      void inspectPhone(urlPhone);
    }
  }, [urlPhone, inspectPhone]);

  async function handleAdjust(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await adminFetch("/api/admin/wallets", {
        method: "POST",
        body: JSON.stringify({
          phone,
          currencyType,
          deltaAmount: Number(deltaAmount),
          note: note || undefined,
        }),
      });
      setNote("");
      setNotice("Wallet adjusted, appended to ledger, and logged to audit trail.");
      await load();
      await inspectPhone(phone);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Adjustment failed");
    }
  }

  return (
    <div className="space-y-5">
      {/* Hero Phone Lookup Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void inspectPhone(lookupPhone);
        }}
        className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-4 shadow-2xs sm:flex-row"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <Input
            className="pl-9 font-mono"
            placeholder="Lookup phone number (e.g. 01712345678 or +8801712345678)..."
            value={lookupPhone}
            onChange={(e) => setLookupPhone(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={lookingUp}>
          {lookingUp ? "Searching..." : "Inspect Phone Wallet"}
        </Button>
      </form>

      {notice ? (
        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
          {notice}
        </div>
      ) : null}
      {error ? (
        <div className="rounded-2xl border border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
          {error}
        </div>
      ) : null}

      {/* Selected Phone Wallet Bento Summary + Ledger */}
      {selectedWallet ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <KpiBentoCard
              icon={Wallet}
              label="Store Credit Balance"
              value={`৳${selectedWallet.creditBalance}`}
              subtext="Refunds & admin credit adjustments"
            />
            <KpiBentoCard
              icon={Coins}
              label="Loyalty Coin Balance"
              value={`${selectedWallet.coinBalance} coins`}
              subtext="Earned on delivered orders"
            />
            <KpiBentoCard
              icon={UserCheck}
              label="Linked Identity"
              value={selectedWallet.customer?.name ?? "Guest Phone"}
              delta={`${selectedWallet.lifetimeOrderCount} orders`}
              deltaTone={selectedWallet.customer ? "positive" : "neutral"}
              subtext={selectedWallet.phone}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>
                Append-Only Ledger — {selectedWallet.phone} (
                {selectedWallet.transactions.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-secondary/60 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="px-4 py-2.5">Reason</th>
                    <th className="px-4 py-2.5 text-right">Delta</th>
                    <th className="px-4 py-2.5 text-right">Balance After</th>
                    <th className="px-4 py-2.5">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {selectedWallet.transactions.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-6 text-center text-muted-foreground"
                      >
                        No ledger transactions yet for this phone number.
                      </td>
                    </tr>
                  ) : (
                    selectedWallet.transactions.map((tx) => {
                      const positive = Number(tx.deltaAmount) >= 0;
                      return (
                        <tr key={tx.id}>
                          <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-muted-foreground">
                            {new Date(tx.createdAt).toLocaleString()}
                          </td>
                          <td className="px-4 py-2.5 uppercase font-medium">
                            {tx.currencyType}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px]">
                            {tx.reasonType}
                          </td>
                          <td
                            className={`px-4 py-2.5 text-right font-semibold tabular-nums ${
                              positive
                                ? "text-emerald-700 dark:text-emerald-300"
                                : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {positive ? "+" : ""}
                            {tx.deltaAmount}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-foreground">
                            {tx.balanceAfter}
                          </td>
                          <td className="px-4 py-2.5 text-muted-foreground">
                            {tx.note ?? "—"}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <BentoGrid className="[&>*:first-child]:md:col-span-2 [&>*:first-child]:xl:col-span-4 [&>*:last-child]:md:col-span-4 [&>*:last-child]:xl:col-span-8">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wallet className="size-4" /> Manual Ledger Adjustment
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAdjust} className="space-y-3">
              <Input
                required
                placeholder="Phone (e.g. 01712345678)"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <Select
                value={currencyType}
                onChange={(e) =>
                  setCurrencyType(e.target.value as "credit" | "coin")
                }
              >
                <option value="credit">Store Credit (৳)</option>
                <option value="coin">Loyalty Coins</option>
              </Select>
              <Input
                required
                type="number"
                step="0.01"
                placeholder="Delta (+ to add, - to deduct)"
                value={deltaAmount}
                onChange={(e) => setDeltaAmount(e.target.value)}
              />
              <Input
                required
                placeholder="Mandatory audit reason / note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <Button type="submit" className="w-full">
                Apply Ledger Adjustment
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Active Phone Wallets ({wallets.length})</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-secondary/60 text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Normalized Phone</th>
                  <th className="px-4 py-2.5 text-right">Store Credit</th>
                  <th className="px-4 py-2.5 text-right">Loyalty Coins</th>
                  <th className="px-4 py-2.5">Identity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {wallets.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-6 text-center text-muted-foreground"
                    >
                      No wallets created yet.
                    </td>
                  </tr>
                ) : (
                  wallets.map((w) => (
                    <tr
                      key={w.id}
                      onClick={() => void inspectPhone(w.phone)}
                      className="cursor-pointer transition-colors hover:bg-secondary/40"
                    >
                      <td className="px-4 py-2.5 font-mono font-semibold text-foreground">
                        {w.phone}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                        ৳{w.creditBalance}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                        {w.coinBalance} coins
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge
                          status={w.customerId ? "registered" : "guest"}
                          label={w.customerId ? "Registered" : "Guest Phone"}
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </BentoGrid>
    </div>
  );
}
