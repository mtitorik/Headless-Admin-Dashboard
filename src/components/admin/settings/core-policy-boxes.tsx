"use client";

import * as React from "react";
import { Coins, RotateCcw, ShieldCheck, ShoppingCart } from "lucide-react";
import { BentoBox } from "@/components/admin/bento-grid";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { FloatingInput, Input } from "@/components/ui/input";
import type { StoreSettings } from "./settings-types";

export function CurrencySettingsBox({
  settings,
  onChange,
  saving,
  onSave,
}: {
  settings: StoreSettings | null;
  onChange: (next: StoreSettings) => void;
  saving: boolean;
  onSave: () => void;
}) {
  return (
    <BentoBox colSpan={{ md: 3, xl: 4 }} title="Currency" icon={Coins}>
      {!settings ? (
        <div className="admin-shimmer h-32 rounded-xl" />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSave();
          }}
          className="flex h-full flex-col justify-between gap-4"
        >
          <div className="grid grid-cols-2 gap-2">
            <FloatingInput
              required
              label="Currency Code *"
              value={settings.currencyCode}
              onChange={(e) =>
                onChange({ ...settings, currencyCode: e.target.value.toUpperCase() })
              }
            />
            <FloatingInput
              required
              label="Symbol *"
              value={settings.currencySymbol}
              onChange={(e) =>
                onChange({ ...settings, currencySymbol: e.target.value })
              }
            />
          </div>
          <Button type="submit" size="sm" disabled={saving}>
            {saving ? "Saving..." : "Save Currency"}
          </Button>
        </form>
      )}
    </BentoBox>
  );
}

export function CheckoutRulesBox({
  settings,
  onChange,
  saving,
  onSave,
}: {
  settings: StoreSettings | null;
  onChange: (next: StoreSettings) => void;
  saving: boolean;
  onSave: () => void;
}) {
  return (
    <BentoBox
      colSpan={{ md: 3, xl: 4 }}
      title="Checkout & COD Rules"
      icon={ShoppingCart}
    >
      {!settings ? (
        <div className="admin-shimmer h-32 rounded-xl" />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSave();
          }}
          className="flex h-full flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <FloatingInput
              required
              type="number"
              min={1}
              label="Stock Reservation Timer (Minutes) *"
              value={settings.stockReservationMinutes}
              onChange={(e) =>
                onChange({
                  ...settings,
                  stockReservationMinutes: Number(e.target.value),
                })
              }
            />
            <label className="flex items-center gap-2.5 rounded-xl border border-border bg-secondary/30 px-3 py-2.5 text-xs font-medium text-foreground">
              <input
                type="checkbox"
                checked={settings.requirePrepaidDeliveryFee}
                onChange={(e) =>
                  onChange({
                    ...settings,
                    requirePrepaidDeliveryFee: e.target.checked,
                  })
                }
              />
              Require Prepaid Delivery Fee on COD
            </label>
          </div>
          <Button type="submit" size="sm" disabled={saving}>
            {saving ? "Saving..." : "Save Checkout"}
          </Button>
        </form>
      )}
    </BentoBox>
  );
}

export function ReturnsPolicyBox({
  settings,
  onChange,
  saving,
  onSave,
}: {
  settings: StoreSettings | null;
  onChange: (next: StoreSettings) => void;
  saving: boolean;
  onSave: () => void;
}) {
  return (
    <BentoBox
      colSpan={{ md: 3, xl: 4 }}
      title="Returns & Refunds"
      icon={RotateCcw}
    >
      {!settings ? (
        <div className="admin-shimmer h-32 rounded-xl" />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSave();
          }}
          className="flex h-full flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <FloatingInput
              required
              type="number"
              min={0}
              label="Return Window (Days) *"
              value={settings.returnWindowDays}
              onChange={(e) =>
                onChange({ ...settings, returnWindowDays: Number(e.target.value) })
              }
            />
            <label className="flex items-center gap-2.5 rounded-xl border border-border bg-secondary/30 px-3 py-2.5 text-xs font-medium text-foreground">
              <input
                type="checkbox"
                checked={settings.refundsEnabled}
                onChange={(e) =>
                  onChange({ ...settings, refundsEnabled: e.target.checked })
                }
              />
              Enable Refunds (Credit / Manual Payout)
            </label>
          </div>
          <Button type="submit" size="sm" disabled={saving}>
            {saving ? "Saving..." : "Save Returns"}
          </Button>
        </form>
      )}
    </BentoBox>
  );
}

export function LoyaltyCoinsBox({
  settings,
  sym,
  onChange,
  saving,
  onSave,
}: {
  settings: StoreSettings | null;
  sym: string;
  onChange: (next: StoreSettings) => void;
  saving: boolean;
  onSave: () => void;
}) {
  return (
    <BentoBox
      colSpan={{ md: 3, xl: 4 }}
      title="Loyalty Coins & Rewards"
      icon={Coins}
    >
      {!settings ? (
        <div className="admin-shimmer h-32 rounded-xl" />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSave();
          }}
          className="flex h-full flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <FloatingInput
              required
              label={`Coins Earned per ${sym}1 *`}
              value={settings.coinsPerCurrencyUnit}
              onChange={(e) =>
                onChange({ ...settings, coinsPerCurrencyUnit: e.target.value })
              }
            />
            <FloatingInput
              required
              label={`1 Coin Redemption Value (${sym}) *`}
              value={settings.coinRedemptionValue}
              onChange={(e) =>
                onChange({ ...settings, coinRedemptionValue: e.target.value })
              }
            />
          </div>
          <Button type="submit" size="sm" disabled={saving}>
            {saving ? "Saving..." : "Save Loyalty"}
          </Button>
        </form>
      )}
    </BentoBox>
  );
}

export function Staff2faBox({
  totpEnabled,
  totpSetup,
  totpCode,
  onTotpCodeChange,
  onStartTotp,
  onConfirmTotp,
  onCancelSetup,
  onDisableTotp,
}: {
  totpEnabled: boolean;
  totpSetup: { secret: string; otpauthUri: string } | null;
  totpCode: string;
  onTotpCodeChange: (v: string) => void;
  onStartTotp: () => void;
  onConfirmTotp: (e: React.FormEvent) => void;
  onCancelSetup: () => void;
  onDisableTotp: () => void;
}) {
  return (
    <BentoBox
      colSpan={{ md: 6, xl: 8 }}
      title="Staff 2FA Security (TOTP)"
      icon={ShieldCheck}
      headerAction={
        <Badge variant={totpEnabled ? "success" : "secondary"}>
          {totpEnabled ? "Enabled" : "Disabled"}
        </Badge>
      }
      bodyClassName="space-y-3 text-xs text-muted-foreground"
    >
      {totpEnabled ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary/30 p-3.5">
          <p className="text-foreground">
            Your account requires a 6-digit TOTP authenticator code at sign-in.
          </p>
          <Button variant="destructive" size="sm" onClick={onDisableTotp}>
            Disable 2FA
          </Button>
        </div>
      ) : totpSetup ? (
        <form onSubmit={onConfirmTotp} className="space-y-3">
          <p>Add this Base32 secret to Google Authenticator or 1Password:</p>
          <code className="block break-all rounded-xl border border-border bg-secondary p-2.5 font-mono text-[11px] text-foreground">
            {totpSetup.secret}
          </code>
          <div className="flex flex-wrap gap-2">
            <Input
              required
              maxLength={6}
              className="max-w-48 font-mono"
              placeholder="6-digit code"
              value={totpCode}
              onChange={(e) => onTotpCodeChange(e.target.value)}
            />
            <Button type="submit" size="sm">
              Verify &amp; Enable 2FA
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onCancelSetup}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary/30 p-3.5">
          <p>
            Protect your staff login with RFC 6238 time-based one-time passwords.
          </p>
          <Button variant="outline" size="sm" onClick={onStartTotp}>
            Setup TOTP 2FA
          </Button>
        </div>
      )}
    </BentoBox>
  );
}
