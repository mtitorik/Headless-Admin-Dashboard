"use client";

import * as React from "react";
import { Wallet } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";

interface WalletRow {
  id: string;
  phone: string;
  customerId: string | null;
  creditBalance: string;
  coinBalance: number;
  updatedAt: string;
}

export default function AdminWalletsPage() {
  const [wallets, setWallets] = React.useState<WalletRow[]>([]);
  const [phone, setPhone] = React.useState("");
  const [currencyType, setCurrencyType] = React.useState<"credit" | "coin">("credit");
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
      setPhone("");
      setNote("");
      setNotice("Wallet adjusted, appended to ledger, and logged to audit trail.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Adjustment failed");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-950">
          Phone-Linked Wallets (Store Credit &amp; Loyalty Coins)
        </h1>
        <p className="text-sm text-zinc-500">
          Anchored to canonical normalized phone numbers so both guest and registered buyers can check and redeem balances via OTP.
        </p>
      </div>

      {notice ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
          {notice}
        </div>
      ) : null}
      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {error}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wallet className="h-4 w-4" /> Manual Ledger Adjustment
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
                placeholder="Reason / Note"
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
              <thead className="border-b bg-zinc-50 text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">Normalized Phone</th>
                  <th className="px-4 py-2.5">Store Credit</th>
                  <th className="px-4 py-2.5">Loyalty Coins</th>
                  <th className="px-4 py-2.5">Linked Account</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {wallets.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-zinc-500">
                      No wallets created yet.
                    </td>
                  </tr>
                ) : (
                  wallets.map((w) => (
                    <tr key={w.id}>
                      <td className="px-4 py-2.5 font-mono font-medium text-zinc-900">
                        {w.phone}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-emerald-700">
                        ৳{w.creditBalance}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-amber-700">
                        {w.coinBalance} coins
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant={w.customerId ? "success" : "secondary"}>
                          {w.customerId ? "Registered" : "Guest Phone"}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
