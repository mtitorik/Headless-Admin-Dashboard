"use client";

import * as React from "react";
import {
  Activity,
  Bell,
  Building2,
  Coins,
  CreditCard,
  MapPin,
  Pencil,
  Plus,
  Receipt,
  ShieldCheck,
  ShoppingCart,
  Truck,
  RotateCcw,
} from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FloatingInput, Input, Select } from "@/components/ui/input";
import { BentoGrid } from "@/components/admin/bento-grid";
import { ConfirmDeleteButton } from "@/components/admin/confirm-delete-button";
import {
  CheckoutRulesBox,
  CurrencySettingsBox,
  LoyaltyCoinsBox,
  ReturnsPolicyBox,
  Staff2faBox,
} from "@/components/admin/settings/core-policy-boxes";
import type {
  ExtendedSettingsConfig,
  ShippingZoneRow,
  StoreSettings,
} from "@/components/admin/settings/settings-types";
import { useToast } from "@/components/admin/toast";

export default function AdminSettingsPage() {
  const toast = useToast();
  const [settings, setSettings] = React.useState<StoreSettings | null>(null);
  const [zones, setZones] = React.useState<ShippingZoneRow[]>([]);
  const [totpEnabled, setTotpEnabled] = React.useState(false);
  const [totpSetup, setTotpSetup] = React.useState<{
    secret: string;
    otpauthUri: string;
  } | null>(null);
  const [totpCode, setTotpCode] = React.useState("");
  const [savingSection, setSavingSection] = React.useState<string | null>(null);
  const [ext, setExt] = React.useState<ExtendedSettingsConfig>({});

  // Quick Inside / Outside Pair Builder
  const [pairForm, setPairForm] = React.useState({
    locationName: "",
    insideFee: "",
    outsideFee: "",
    insideFreeAbove: "",
    outsideFreeAbove: "",
  });

  // Custom Location Zone Create / Edit Form
  const [editingZoneId, setEditingZoneId] = React.useState<string | null>(null);
  const [zoneForm, setZoneForm] = React.useState({
    name: "",
    regionsText: "",
    rateType: "flat" as "flat" | "weight_based",
    baseFee: "",
    perKgFee: "",
    freeAboveAmount: "",
    isActive: true,
  });

  const loadAll = React.useCallback(async () => {
    try {
      const [s, me, z] = await Promise.all([
        adminFetch<StoreSettings>("/api/admin/settings"),
        adminFetch<{ user: { totpEnabled: boolean } }>("/api/admin/auth/me"),
        adminFetch<ShippingZoneRow[]>("/api/admin/shipping-zones"),
      ]);
      setSettings(s);
      setExt(s.notificationsConfigJson ?? {});
      setTotpEnabled(me.user.totpEnabled);
      setZones(z);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load settings");
    }
  }, [toast]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const sym = settings?.currencySymbol ?? "৳";

  async function savePartialSettings(
    section: string,
    patch: Partial<StoreSettings>,
    successMsg: string
  ) {
    setSavingSection(section);
    try {
      const updated = await adminFetch<StoreSettings>("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify(patch),
      });
      setSettings(updated);
      if (updated.notificationsConfigJson) {
        setExt(updated.notificationsConfigJson);
      }
      toast.success(successMsg);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSavingSection(null);
    }
  }

  async function saveExtendedSection<K extends keyof ExtendedSettingsConfig>(
    sectionKey: K,
    sectionVal: NonNullable<ExtendedSettingsConfig[K]>,
    successMsg: string
  ) {
    const nextConfig: ExtendedSettingsConfig = {
      ...ext,
      [sectionKey]: sectionVal,
    };
    setExt(nextConfig);
    await savePartialSettings(
      sectionKey,
      { notificationsConfigJson: nextConfig },
      successMsg
    );
  }

  async function createPair(e: React.FormEvent) {
    e.preventDefault();
    try {
      await adminFetch("/api/admin/shipping-zones", {
        method: "POST",
        body: JSON.stringify({
          mode: "pair",
          locationName: pairForm.locationName,
          insideFee: pairForm.insideFee,
          outsideFee: pairForm.outsideFee,
          insideFreeAbove: pairForm.insideFreeAbove || null,
          outsideFreeAbove: pairForm.outsideFreeAbove || null,
        }),
      });
      toast.success(
        `Created Inside ${pairForm.locationName} & Outside ${pairForm.locationName}.`
      );
      setPairForm({
        locationName: "",
        insideFee: "",
        outsideFee: "",
        insideFreeAbove: "",
        outsideFreeAbove: "",
      });
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create pair");
    }
  }

  function resetZoneForm() {
    setEditingZoneId(null);
    setZoneForm({
      name: "",
      regionsText: "",
      rateType: "flat",
      baseFee: "",
      perKgFee: "",
      freeAboveAmount: "",
      isActive: true,
    });
  }

  function startEditZone(z: ShippingZoneRow) {
    const rate = z.rates[0];
    setEditingZoneId(z.id);
    setZoneForm({
      name: z.name,
      regionsText: (z.regionsJson ?? []).join(", "),
      rateType: rate?.rateType ?? "flat",
      baseFee: rate?.baseFee ?? "0.00",
      perKgFee: rate?.perKgFee ?? "",
      freeAboveAmount: rate?.freeAboveAmount ?? "",
      isActive: z.isActive,
    });
  }

  async function saveZone(e: React.FormEvent) {
    e.preventDefault();
    const regions = zoneForm.regionsText
      .split(",")
      .map((r) => r.trim())
      .filter(Boolean);

    const payload = {
      name: zoneForm.name,
      regions,
      rateType: zoneForm.rateType,
      baseFee: zoneForm.baseFee,
      perKgFee:
        zoneForm.rateType === "weight_based"
          ? zoneForm.perKgFee || "0.00"
          : null,
      freeAboveAmount: zoneForm.freeAboveAmount || null,
      isActive: zoneForm.isActive,
    };

    try {
      if (editingZoneId) {
        await adminFetch(`/api/admin/shipping-zones/${editingZoneId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        toast.success("Delivery zone updated.");
      } else {
        await adminFetch("/api/admin/shipping-zones", {
          method: "POST",
          body: JSON.stringify({ mode: "single", ...payload }),
        });
        toast.success("Delivery zone created.");
      }
      resetZoneForm();
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save zone");
    }
  }

  async function startTotp() {
    try {
      const res = await adminFetch<{ secret: string; otpauthUri: string }>(
        "/api/admin/auth/2fa",
        { method: "POST", body: JSON.stringify({ action: "setup" }) }
      );
      setTotpSetup(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "2FA setup failed");
    }
  }

  async function confirmTotp(e: React.FormEvent) {
    e.preventDefault();
    try {
      await adminFetch("/api/admin/auth/2fa", {
        method: "POST",
        body: JSON.stringify({ action: "enable", code: totpCode }),
      });
      setTotpEnabled(true);
      setTotpSetup(null);
      setTotpCode("");
      toast.success("TOTP 2FA enabled.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid TOTP code");
    }
  }

  async function disableTotp() {
    const secret = window.prompt(
      "Enter your current password or 6-digit 2FA code to disable 2FA:"
    );
    if (!secret || !secret.trim()) return;
    const trimmed = secret.trim();
    const isCode = /^\d{6,8}$/.test(trimmed);
    try {
      await adminFetch("/api/admin/auth/2fa", {
        method: "POST",
        body: JSON.stringify({
          action: "disable",
          ...(isCode ? { code: trimmed } : { password: trimmed }),
        }),
      });
      setTotpEnabled(false);
      toast.success("TOTP 2FA disabled.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to disable 2FA");
    }
  }

  return (
    <div className="space-y-6">
      {/* Row 1: Modular Bento Setting Boxes */}
      <BentoGrid>
        <CurrencySettingsBox
          settings={settings}
          onChange={setSettings}
          saving={savingSection === "currency"}
          onSave={() =>
            settings &&
            void savePartialSettings(
              "currency",
              {
                currencyCode: settings.currencyCode,
                currencySymbol: settings.currencySymbol,
              },
              "Currency settings updated."
            )
          }
        />
        <CheckoutRulesBox
          settings={settings}
          onChange={setSettings}
          saving={savingSection === "checkout"}
          onSave={() =>
            settings &&
            void savePartialSettings(
              "checkout",
              {
                stockReservationMinutes: settings.stockReservationMinutes,
                requirePrepaidDeliveryFee: settings.requirePrepaidDeliveryFee,
              },
              "Checkout rules updated."
            )
          }
        />
        <ReturnsPolicyBox
          settings={settings}
          onChange={setSettings}
          saving={savingSection === "returns"}
          onSave={() =>
            settings &&
            void savePartialSettings(
              "returns",
              {
                returnWindowDays: settings.returnWindowDays,
                refundsEnabled: settings.refundsEnabled,
              },
              "Return & refund policy updated."
            )
          }
        />
        <LoyaltyCoinsBox
          settings={settings}
          sym={sym}
          onChange={setSettings}
          saving={savingSection === "loyalty"}
          onSave={() =>
            settings &&
            void savePartialSettings(
              "loyalty",
              {
                coinsPerCurrencyUnit: settings.coinsPerCurrencyUnit,
                coinRedemptionValue: settings.coinRedemptionValue,
              },
              "Loyalty coin rates updated."
            )
          }
        />
        <Staff2faBox
          totpEnabled={totpEnabled}
          totpSetup={totpSetup}
          totpCode={totpCode}
          onTotpCodeChange={setTotpCode}
          onStartTotp={() => void startTotp()}
          onConfirmTotp={(e) => void confirmTotp(e)}
          onCancelSetup={() => {
            setTotpSetup(null);
            setTotpCode("");
          }}
          onDisableTotp={() => void disableTotp()}
        />
      </BentoGrid>

      {/* Row 2: Delivery Charges (Dedicated Bento Boxes + Live Zones) */}
      <BentoGrid className="[&>*]:md:col-span-3 [&>*]:xl:col-span-4">
        {/* Box 6: Quick Inside / Outside <Any Location> Pair */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="size-4 text-muted-foreground" />
              Inside / Outside Location Pair
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void createPair(e)} className="space-y-3">
              <FloatingInput
                required
                label="Location Name * (e.g. Chattogram)"
                value={pairForm.locationName}
                onChange={(e) =>
                  setPairForm({ ...pairForm, locationName: e.target.value })
                }
              />
              <div className="grid grid-cols-2 gap-2">
                <FloatingInput
                  required
                  type="number"
                  step="0.01"
                  min="0"
                  label={`Inside Fee (${sym}) *`}
                  value={pairForm.insideFee}
                  onChange={(e) =>
                    setPairForm({ ...pairForm, insideFee: e.target.value })
                  }
                />
                <FloatingInput
                  required
                  type="number"
                  step="0.01"
                  min="0"
                  label={`Outside Fee (${sym}) *`}
                  value={pairForm.outsideFee}
                  onChange={(e) =>
                    setPairForm({ ...pairForm, outsideFee: e.target.value })
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <FloatingInput
                  type="number"
                  step="0.01"
                  min="0"
                  label={`Inside Free ≥ (${sym})`}
                  value={pairForm.insideFreeAbove}
                  onChange={(e) =>
                    setPairForm({
                      ...pairForm,
                      insideFreeAbove: e.target.value,
                    })
                  }
                />
                <FloatingInput
                  type="number"
                  step="0.01"
                  min="0"
                  label={`Outside Free ≥ (${sym})`}
                  value={pairForm.outsideFreeAbove}
                  onChange={(e) =>
                    setPairForm({
                      ...pairForm,
                      outsideFreeAbove: e.target.value,
                    })
                  }
                />
              </div>
              <Button type="submit" variant="secondary" className="w-full">
                <Plus className="size-4" /> Add Inside / Outside Pair
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Box 7: Custom Location Zone Form */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Truck className="size-4 text-muted-foreground" />
              {editingZoneId ? "Edit Delivery Zone" : "Custom Location Zone"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void saveZone(e)} className="space-y-3">
              <FloatingInput
                required
                label="Zone Name * (e.g. Dhaka Sub-Urban)"
                value={zoneForm.name}
                onChange={(e) =>
                  setZoneForm({ ...zoneForm, name: e.target.value })
                }
              />
              <FloatingInput
                label="Covered Cities / Areas (comma-separated)"
                value={zoneForm.regionsText}
                onChange={(e) =>
                  setZoneForm({ ...zoneForm, regionsText: e.target.value })
                }
              />
              <div className="grid grid-cols-2 gap-2">
                <Select
                  className="h-10"
                  value={zoneForm.rateType}
                  onChange={(e) =>
                    setZoneForm({
                      ...zoneForm,
                      rateType: e.target.value as "flat" | "weight_based",
                    })
                  }
                >
                  <option value="flat">Flat Rate</option>
                  <option value="weight_based">Weight-Based</option>
                </Select>
                <FloatingInput
                  required
                  type="number"
                  step="0.01"
                  min="0"
                  label={`Delivery Fee (${sym}) *`}
                  value={zoneForm.baseFee}
                  onChange={(e) =>
                    setZoneForm({ ...zoneForm, baseFee: e.target.value })
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                {zoneForm.rateType === "weight_based" ? (
                  <FloatingInput
                    type="number"
                    step="0.01"
                    min="0"
                    label={`Extra per kg (${sym})`}
                    value={zoneForm.perKgFee}
                    onChange={(e) =>
                      setZoneForm({ ...zoneForm, perKgFee: e.target.value })
                    }
                  />
                ) : null}
                <FloatingInput
                  type="number"
                  step="0.01"
                  min="0"
                  label={`Free Above (${sym}, optional)`}
                  className={
                    zoneForm.rateType !== "weight_based" ? "col-span-2" : ""
                  }
                  value={zoneForm.freeAboveAmount}
                  onChange={(e) =>
                    setZoneForm({
                      ...zoneForm,
                      freeAboveAmount: e.target.value,
                    })
                  }
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={zoneForm.isActive}
                  onChange={(e) =>
                    setZoneForm({ ...zoneForm, isActive: e.target.checked })
                  }
                />
                Active at Checkout &amp; Admin Orders
              </label>
              <div className="flex gap-2">
                <Button type="submit" className="flex-1">
                  {editingZoneId ? (
                    "Save Changes"
                  ) : (
                    <>
                      <Plus className="size-4" /> Create Zone
                    </>
                  )}
                </Button>
                {editingZoneId ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={resetZoneForm}
                  >
                    Cancel
                  </Button>
                ) : null}
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Box 8: Configured Delivery Zones */}
        <Card>
          <CardHeader>
            <CardTitle>Active Delivery Zones ({zones.length})</CardTitle>
          </CardHeader>
          <CardContent className="max-h-[420px] space-y-2.5 overflow-y-auto">
            {zones.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No delivery zones configured yet.
              </p>
            ) : (
              zones.map((z) => {
                const rate = z.rates[0];
                return (
                  <div
                    key={z.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border bg-secondary/35 px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-foreground">
                          {z.name}
                        </span>
                        {rate ? (
                          <Badge variant="secondary">
                            {sym}
                            {rate.baseFee}
                            {rate.rateType === "weight_based" && rate.perKgFee
                              ? ` + ${sym}${rate.perKgFee}/kg`
                              : ""}
                          </Badge>
                        ) : null}
                        {rate?.freeAboveAmount ? (
                          <Badge variant="success">
                            Free ≥ {sym}
                            {rate.freeAboveAmount}
                          </Badge>
                        ) : null}
                      </div>
                      {z.regionsJson && z.regionsJson.length > 0 ? (
                        <p className="truncate text-[11px] text-muted-foreground">
                          {z.regionsJson.join(", ")}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await adminFetch(`/api/admin/shipping-zones/${z.id}`, {
                              method: "PATCH",
                              body: JSON.stringify({ isActive: !z.isActive }),
                            });
                            toast.success(
                              `${z.name} ${z.isActive ? "paused" : "activated"}.`
                            );
                            await loadAll();
                          } catch (err) {
                            toast.error(
                              err instanceof Error ? err.message : "Update failed"
                            );
                          }
                        }}
                        className={`cursor-pointer rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                          z.isActive
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-secondary text-muted-foreground"
                        }`}
                      >
                        {z.isActive ? "Active" : "Paused"}
                      </button>
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Edit delivery zone"
                        onClick={() => startEditZone(z)}
                      >
                        <Pencil className="size-3.5 text-muted-foreground" />
                      </Button>
                      <ConfirmDeleteButton
                        title="Delete delivery zone"
                        onConfirm={async () => {
                          try {
                            await adminFetch(`/api/admin/shipping-zones/${z.id}`, {
                              method: "DELETE",
                            });
                            toast.success("Delivery zone deleted.");
                            await loadAll();
                          } catch (err) {
                            toast.error(
                              err instanceof Error ? err.message : "Delete failed"
                            );
                          }
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </BentoGrid>
      {/* Row 3: Receipt Contact, Notifications, Payments, Couriers, Tax & Tracking */}
      <BentoGrid className="[&>*]:md:col-span-3 [&>*]:xl:col-span-4">
        {/* Box 9: Receipt & Invoice Contact Info */}
        <Card className="flex flex-col justify-between">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="size-4 text-muted-foreground" />
              Receipt &amp; Invoice Contact
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void saveExtendedSection(
                  "contact",
                  ext.contact ?? {},
                  "Receipt & invoice contact info saved."
                );
              }}
              className="flex h-full flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <FloatingInput
                    label="Support Phone"
                    value={ext.contact?.supportPhone ?? ""}
                    onChange={(e) =>
                      setExt({
                        ...ext,
                        contact: { ...ext.contact, supportPhone: e.target.value },
                      })
                    }
                  />
                  <FloatingInput
                    type="email"
                    label="Support Email"
                    value={ext.contact?.supportEmail ?? ""}
                    onChange={(e) =>
                      setExt({
                        ...ext,
                        contact: { ...ext.contact, supportEmail: e.target.value },
                      })
                    }
                  />
                </div>
                <FloatingInput
                  label="Physical Store / Hub Address"
                  value={ext.contact?.storeAddress ?? ""}
                  onChange={(e) =>
                    setExt({
                      ...ext,
                      contact: { ...ext.contact, storeAddress: e.target.value },
                    })
                  }
                />
                <div className="grid grid-cols-2 gap-2">
                  <FloatingInput
                    label="Website URL"
                    value={ext.contact?.websiteUrl ?? ""}
                    onChange={(e) =>
                      setExt({
                        ...ext,
                        contact: { ...ext.contact, websiteUrl: e.target.value },
                      })
                    }
                  />
                  <FloatingInput
                    label="BIN / Tax ID"
                    value={ext.contact?.taxId ?? ""}
                    onChange={(e) =>
                      setExt({
                        ...ext,
                        contact: { ...ext.contact, taxId: e.target.value },
                      })
                    }
                  />
                </div>
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={savingSection === "contact"}
              >
                {savingSection === "contact" ? "Saving..." : "Save Contact Info"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Box 10: Notifications & Alerts */}
        <Card className="flex flex-col justify-between">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bell className="size-4 text-muted-foreground" />
              Notifications &amp; Alerts
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void saveExtendedSection(
                  "notifications",
                  ext.notifications ?? {},
                  "Notification preferences saved."
                );
              }}
              className="flex h-full flex-col justify-between gap-4"
            >
              <div className="space-y-2 text-xs">
                {[
                  {
                    key: "smsOrderConfirmed" as const,
                    label: "SMS / WhatsApp on Order Confirmed",
                  },
                  {
                    key: "smsShipped" as const,
                    label: "Send Tracking Link When Shipped",
                  },
                  {
                    key: "smsDelivered" as const,
                    label: "Confirmation & Coin Alert on Delivery",
                  },
                  {
                    key: "smsReturnResolved" as const,
                    label: "Notify Customer on Return Resolution",
                  },
                ].map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center gap-2.5 rounded-xl border border-border bg-secondary/30 px-3 py-2 font-medium text-foreground"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(ext.notifications?.[item.key])}
                      onChange={(e) =>
                        setExt({
                          ...ext,
                          notifications: {
                            ...ext.notifications,
                            [item.key]: e.target.checked,
                          },
                        })
                      }
                    />
                    {item.label}
                  </label>
                ))}
                <FloatingInput
                  type="email"
                  label="Low-Stock Admin Alert Email"
                  value={ext.notifications?.lowStockAlertEmail ?? ""}
                  onChange={(e) =>
                    setExt({
                      ...ext,
                      notifications: {
                        ...ext.notifications,
                        lowStockAlertEmail: e.target.value,
                      },
                    })
                  }
                />
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={savingSection === "notifications"}
              >
                {savingSection === "notifications"
                  ? "Saving..."
                  : "Save Notifications"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Box 11: Payment Methods & COD Limits */}
        <Card className="flex flex-col justify-between">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="size-4 text-muted-foreground" />
              Payment Methods &amp; COD Limits
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void saveExtendedSection(
                  "payments",
                  ext.payments ?? {},
                  "Payment gateways & COD limits saved."
                );
              }}
              className="flex h-full flex-col justify-between gap-4"
            >
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { key: "codEnabled" as const, label: "Cash on Delivery" },
                    { key: "bkashEnabled" as const, label: "bKash" },
                    { key: "nagadEnabled" as const, label: "Nagad" },
                    { key: "cardEnabled" as const, label: "Card / SSLCommerz" },
                  ].map((pm) => (
                    <label
                      key={pm.key}
                      className="flex items-center gap-2 rounded-xl border border-border bg-secondary/30 px-2.5 py-2 font-medium text-foreground"
                    >
                      <input
                        type="checkbox"
                        checked={ext.payments?.[pm.key] ?? pm.key === "codEnabled"}
                        onChange={(e) =>
                          setExt({
                            ...ext,
                            payments: {
                              ...ext.payments,
                              [pm.key]: e.target.checked,
                            },
                          })
                        }
                      />
                      {pm.label}
                    </label>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <FloatingInput
                    type="number"
                    min="0"
                    label={`Max COD Limit (${sym})`}
                    value={ext.payments?.maxCodAmount ?? ""}
                    onChange={(e) =>
                      setExt({
                        ...ext,
                        payments: { ...ext.payments, maxCodAmount: e.target.value },
                      })
                    }
                  />
                  <FloatingInput
                    type="number"
                    min="0"
                    label={`Min Order (${sym})`}
                    value={ext.payments?.minOrderAmount ?? ""}
                    onChange={(e) =>
                      setExt({
                        ...ext,
                        payments: {
                          ...ext.payments,
                          minOrderAmount: e.target.value,
                        },
                      })
                    }
                  />
                </div>
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={savingSection === "payments"}
              >
                {savingSection === "payments" ? "Saving..." : "Save Payments"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Box 12: Courier Integrations */}
        <Card className="flex flex-col justify-between">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Truck className="size-4 text-muted-foreground" />
              Courier Integrations
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void saveExtendedSection(
                  "couriers",
                  ext.couriers ?? {},
                  "Courier integration settings saved."
                );
              }}
              className="flex h-full flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <Select
                  className="h-10"
                  value={ext.couriers?.defaultCourier ?? "steadfast"}
                  onChange={(e) =>
                    setExt({
                      ...ext,
                      couriers: {
                        ...ext.couriers,
                        defaultCourier: e.target.value as
                          | "steadfast"
                          | "pathao"
                          | "redx"
                          | "mock",
                      },
                    })
                  }
                >
                  <option value="steadfast">Default: Steadfast</option>
                  <option value="pathao">Default: Pathao</option>
                  <option value="redx">Default: RedX</option>
                  <option value="mock">Default: Mock Courier</option>
                </Select>
                <FloatingInput
                  label="Warehouse Pickup Address"
                  value={ext.couriers?.pickupAddress ?? ""}
                  onChange={(e) =>
                    setExt({
                      ...ext,
                      couriers: {
                        ...ext.couriers,
                        pickupAddress: e.target.value,
                      },
                    })
                  }
                />
                <div className="grid grid-cols-2 gap-2">
                  <FloatingInput
                    type="password"
                    label="Steadfast API Key"
                    value={ext.couriers?.steadfastKey ?? ""}
                    onChange={(e) =>
                      setExt({
                        ...ext,
                        couriers: {
                          ...ext.couriers,
                          steadfastKey: e.target.value,
                        },
                      })
                    }
                  />
                  <FloatingInput
                    label="Pathao Store ID"
                    value={ext.couriers?.pathaoStoreId ?? ""}
                    onChange={(e) =>
                      setExt({
                        ...ext,
                        couriers: {
                          ...ext.couriers,
                          pathaoStoreId: e.target.value,
                        },
                      })
                    }
                  />
                </div>
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={savingSection === "couriers"}
              >
                {savingSection === "couriers" ? "Saving..." : "Save Couriers"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Box 13: VAT / Tax & Order Numbering */}
        <Card className="flex flex-col justify-between">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Receipt className="size-4 text-muted-foreground" />
              VAT / Tax &amp; Order Prefix
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void saveExtendedSection(
                  "tax",
                  ext.tax ?? {},
                  "Tax & order numbering saved."
                );
              }}
              className="flex h-full flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <FloatingInput
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    label="VAT / Tax Rate (%)"
                    value={ext.tax?.vatRatePct ?? "0"}
                    onChange={(e) =>
                      setExt({
                        ...ext,
                        tax: { ...ext.tax, vatRatePct: e.target.value },
                      })
                    }
                  />
                  <FloatingInput
                    label="Order Prefix (e.g. ORD-)"
                    className="font-mono uppercase"
                    value={ext.tax?.orderPrefix ?? "ORD-"}
                    onChange={(e) =>
                      setExt({
                        ...ext,
                        tax: {
                          ...ext.tax,
                          orderPrefix: e.target.value.toUpperCase(),
                        },
                      })
                    }
                  />
                </div>
                <label className="flex items-center gap-2.5 rounded-xl border border-border bg-secondary/30 px-3 py-2.5 text-xs font-medium text-foreground">
                  <input
                    type="checkbox"
                    checked={Boolean(ext.tax?.vatInclusive)}
                    onChange={(e) =>
                      setExt({
                        ...ext,
                        tax: { ...ext.tax, vatInclusive: e.target.checked },
                      })
                    }
                  />
                  Prices Include VAT (Tax-Inclusive)
                </label>
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={savingSection === "tax"}
              >
                {savingSection === "tax" ? "Saving..." : "Save Tax & Prefix"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Box 14: Tracking Pixels & Maintenance */}
        <Card className="flex flex-col justify-between">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="size-4 text-muted-foreground" />
              Tracking Pixels &amp; Maintenance
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void saveExtendedSection(
                  "storefront",
                  ext.storefront ?? {},
                  "Tracking & maintenance settings saved."
                );
              }}
              className="flex h-full flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <FloatingInput
                    label="Meta / FB Pixel ID"
                    className="font-mono"
                    value={ext.storefront?.facebookPixelId ?? ""}
                    onChange={(e) =>
                      setExt({
                        ...ext,
                        storefront: {
                          ...ext.storefront,
                          facebookPixelId: e.target.value,
                        },
                      })
                    }
                  />
                  <FloatingInput
                    label="GTM / GA4 ID"
                    className="font-mono"
                    value={ext.storefront?.gtmId ?? ""}
                    onChange={(e) =>
                      setExt({
                        ...ext,
                        storefront: {
                          ...ext.storefront,
                          gtmId: e.target.value,
                        },
                      })
                    }
                  />
                </div>
                <FloatingInput
                  label="Default Storefront SEO Title"
                  value={ext.storefront?.defaultSeoTitle ?? ""}
                  onChange={(e) =>
                    setExt({
                      ...ext,
                      storefront: {
                        ...ext.storefront,
                        defaultSeoTitle: e.target.value,
                      },
                    })
                  }
                />
                <label className="flex items-center gap-2.5 rounded-xl border border-border bg-secondary/30 px-3 py-2.5 text-xs font-medium text-foreground">
                  <input
                    type="checkbox"
                    checked={Boolean(ext.storefront?.maintenanceMode)}
                    onChange={(e) =>
                      setExt({
                        ...ext,
                        storefront: {
                          ...ext.storefront,
                          maintenanceMode: e.target.checked,
                        },
                      })
                    }
                  />
                  Storefront Maintenance Mode
                </label>
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={savingSection === "storefront"}
              >
                {savingSection === "storefront"
                  ? "Saving..."
                  : "Save Storefront"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </BentoGrid>
    </div>
  );
}
