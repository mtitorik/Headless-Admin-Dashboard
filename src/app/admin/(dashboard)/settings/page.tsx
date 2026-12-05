"use client";

import * as React from "react";
import { ShieldCheck } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface StoreSettings {
  storeName: string;
  currencyCode: string;
  currencySymbol: string;
  stockReservationMinutes: number;
  requirePrepaidDeliveryFee: boolean;
  refundsEnabled: boolean;
  returnWindowDays: number;
  coinsPerCurrencyUnit: string;
  coinRedemptionValue: string;
}

export default function AdminSettingsPage() {
  const [settings, setSettings] = React.useState<StoreSettings | null>(null);
  const [totpEnabled, setTotpEnabled] = React.useState(false);
  const [totpSetup, setTotpSetup] = React.useState<{
    secret: string;
    otpauthUri: string;
  } | null>(null);
  const [totpCode, setTotpCode] = React.useState("");
  const [message, setMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    void (async () => {
      try {
        const [s, me] = await Promise.all([
          adminFetch<StoreSettings>("/api/admin/settings"),
          adminFetch<{ user: { totpEnabled: boolean } }>("/api/admin/auth/me"),
        ]);
        setSettings(s);
        setTotpEnabled(me.user.totpEnabled);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load settings");
      }
    })();
  }, []);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const updated = await adminFetch<StoreSettings>("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify({
          storeName: settings.storeName,
          currencyCode: settings.currencyCode,
          currencySymbol: settings.currencySymbol,
          stockReservationMinutes: settings.stockReservationMinutes,
          requirePrepaidDeliveryFee: settings.requirePrepaidDeliveryFee,
          refundsEnabled: settings.refundsEnabled,
          returnWindowDays: settings.returnWindowDays,
          coinsPerCurrencyUnit: settings.coinsPerCurrencyUnit,
          coinRedemptionValue: settings.coinRedemptionValue,
        }),
      });
      setSettings(updated);
      setMessage("Store settings updated and logged to audit trail.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  }

  async function startTotp() {
    setError(null);
    try {
      const res = await adminFetch<{ secret: string; otpauthUri: string }>(
        "/api/admin/auth/2fa",
        { method: "POST", body: JSON.stringify({ action: "setup" }) }
      );
      setTotpSetup(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "2FA setup failed");
    }
  }

  async function confirmTotp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await adminFetch("/api/admin/auth/2fa", {
        method: "POST",
        body: JSON.stringify({ action: "enable", code: totpCode }),
      });
      setTotpEnabled(true);
      setTotpSetup(null);
      setTotpCode("");
      setMessage("TOTP 2FA enabled for your staff account.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid TOTP code");
    }
  }

  async function disableTotp() {
    setError(null);
    try {
      await adminFetch("/api/admin/auth/2fa", {
        method: "POST",
        body: JSON.stringify({ action: "disable" }),
      });
      setTotpEnabled(false);
      setMessage("TOTP 2FA disabled.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to disable 2FA");
    }
  }

  return (
    <div className="space-y-5">
      {message ? (
        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
          {message}
        </div>
      ) : null}
      {error ? (
        <div className="rounded-2xl border border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
          {error}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Store Configuration</CardTitle>
          </CardHeader>
          <CardContent>
            {!settings ? (
              <p className="text-xs text-muted-foreground">Loading settings...</p>
            ) : (
              <form onSubmit={saveSettings} className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">Store Name</label>
                  <Input
                    value={settings.storeName}
                    onChange={(e) =>
                      setSettings({ ...settings, storeName: e.target.value })
                    }
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground">Currency</label>
                    <Input
                      value={settings.currencyCode}
                      onChange={(e) =>
                        setSettings({ ...settings, currencyCode: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground">Symbol</label>
                    <Input
                      value={settings.currencySymbol}
                      onChange={(e) =>
                        setSettings({ ...settings, currencySymbol: e.target.value })
                      }
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">
                    Checkout Stock Reservation (Minutes)
                  </label>
                  <Input
                    type="number"
                    min={1}
                    value={settings.stockReservationMinutes}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        stockReservationMinutes: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">
                    Return Window (Days)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={settings.returnWindowDays}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        returnWindowDays: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">
                    Coins Earned per Currency Unit
                  </label>
                  <Input
                    value={settings.coinsPerCurrencyUnit}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        coinsPerCurrencyUnit: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">
                    Coin Redemption Value
                  </label>
                  <Input
                    value={settings.coinRedemptionValue}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        coinRedemptionValue: e.target.value,
                      })
                    }
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-medium text-foreground">
                  <input
                    type="checkbox"
                    checked={settings.requirePrepaidDeliveryFee}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        requirePrepaidDeliveryFee: e.target.checked,
                      })
                    }
                  />
                  Require Prepaid Delivery Fee on COD
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-foreground">
                  <input
                    type="checkbox"
                    checked={settings.refundsEnabled}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        refundsEnabled: e.target.checked,
                      })
                    }
                  />
                  Refunds Enabled (Manual Credit / Payout Only)
                </label>
                <div className="sm:col-span-2">
                  <Button type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Save Store Settings"}
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4" /> Staff 2FA (TOTP)
              </CardTitle>
              <Badge variant={totpEnabled ? "success" : "secondary"}>
                {totpEnabled ? "Enabled" : "Disabled"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-xs text-muted-foreground">
            {totpEnabled ? (
              <>
                <p>Your account requires a 6-digit TOTP authenticator code at sign-in.</p>
                <Button variant="destructive" size="sm" onClick={disableTotp}>
                  Disable 2FA
                </Button>
              </>
            ) : totpSetup ? (
              <form onSubmit={confirmTotp} className="space-y-3">
                <p>Add this Base32 secret to Google Authenticator / 1Password:</p>
                <code className="block break-all rounded-xl border border-border bg-secondary p-2.5 font-mono text-[11px] text-foreground">
                  {totpSetup.secret}
                </code>
                <Input
                  required
                  maxLength={6}
                  placeholder="Enter 6-digit code to verify"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                />
                <div className="flex gap-2">
                  <Button type="submit" size="sm" className="flex-1">
                    Verify &amp; Enable 2FA
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setTotpSetup(null);
                      setTotpCode("");
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            ) : (
              <>
                <p>Protect your staff login with RFC 6238 time-based one-time passwords.</p>
                <Button variant="outline" size="sm" onClick={startTotp}>
                  Setup TOTP 2FA
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
