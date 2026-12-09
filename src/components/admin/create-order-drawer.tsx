"use client";

import * as React from "react";
import { Check, ChevronDown, ChevronUp, Minus, Plus, Search, ShoppingBag, Trash2, Wallet, X } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { SlideOverDrawer } from "@/components/admin/slide-over-drawer";

interface VariantOption {
  variantId: string;
  productId: string;
  productTitle: string;
  variantLabel: string;
  sku: string;
  unitPrice: number;
  weightGrams: number;
  availableQty: number;
  isPreorder: boolean;
}

interface ShippingZoneOption {
  id: string;
  name: string;
  baseFee: number;
  freeAboveAmount: number | null;
}

interface OrderFormOptions {
  currencySymbol: string;
  coinRedemptionValue: number;
  variants: VariantOption[];
  shippingZones: ShippingZoneOption[];
}

interface CartLine {
  variant: VariantOption;
  quantity: number;
}

interface WalletPreview {
  creditBalance: string;
  coinBalance: number;
}

export interface CreatedManualOrder {
  id: string;
  orderNumber: string;
  totalAmount: string;
}

export interface DuplicateOrderPrefill {
  customerName: string;
  customerPhone: string;
  shippingAddressLine?: string;
  items: Array<{ variantId: string; quantity: number }>;
}

export function CreateOrderDrawer({
  open,
  onClose,
  onCreated,
  prefill,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (order: CreatedManualOrder) => void;
  prefill?: DuplicateOrderPrefill | null;
}) {
  const [options, setOptions] = React.useState<OrderFormOptions | null>(null);
  const [loadingOpts, setLoadingOpts] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Customer & Shipping
  const [customerName, setCustomerName] = React.useState("");
  const [customerPhone, setCustomerPhone] = React.useState("");
  const [shippingAddressLine, setShippingAddressLine] = React.useState("");
  const [city, setCity] = React.useState("");
  const [area, setArea] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [shippingZoneId, setShippingZoneId] = React.useState("");
  const [customShippingFee, setCustomShippingFee] = React.useState("");

  // Line Items
  const [variantQuery, setVariantQuery] = React.useState("");
  const [catalogOpen, setCatalogOpen] = React.useState(true);
  const [lines, setLines] = React.useState<CartLine[]>([]);

  // Pricing & Status
  const [discountAmount, setDiscountAmount] = React.useState("0");
  const [couponCode, setCouponCode] = React.useState("");
  const [internalNotes, setInternalNotes] = React.useState("");
  const [walletCreditToUse, setWalletCreditToUse] = React.useState("0");
  const [coinsToRedeem, setCoinsToRedeem] = React.useState("0");
  const [paymentMethod, setPaymentMethod] = React.useState<
    "cod" | "online" | "hybrid"
  >("cod");
  const [paymentStatus, setPaymentStatus] = React.useState<
    "unpaid" | "paid" | "pending_delivery_fee"
  >("unpaid");

  // Phone-linked wallet preview
  const [walletPreview, setWalletPreview] = React.useState<WalletPreview | null>(
    null
  );

  // Load variants & shipping zones when drawer opens
  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoadingOpts(true);
    setError(null);
    adminFetch<OrderFormOptions>("/api/admin/orders/options")
      .then((res) => {
        if (cancelled) return;
        setOptions(res);
        if (res.shippingZones.length > 0 && !shippingZoneId) {
          setShippingZoneId(res.shippingZones[0]!.id);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load catalog options"
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingOpts(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, shippingZoneId]);

  // Apply prefill when duplicating an existing order
  React.useEffect(() => {
    if (!open || !prefill || !options) return;
    setCustomerName(prefill.customerName);
    setCustomerPhone(prefill.customerPhone);
    if (prefill.shippingAddressLine) {
      setShippingAddressLine(prefill.shippingAddressLine);
    }
    const matchedLines: CartLine[] = [];
    for (const item of prefill.items) {
      const found = options.variants.find((v) => v.variantId === item.variantId);
      if (found) matchedLines.push({ variant: found, quantity: item.quantity });
    }
    if (matchedLines.length > 0) setLines(matchedLines);
  }, [open, prefill, options]);

  // Debounced phone wallet lookup
  React.useEffect(() => {
    const trimmed = customerPhone.trim();
    if (!open || trimmed.length < 10) {
      setWalletPreview(null);
      return;
    }
    const timer = setTimeout(() => {
      adminFetch<WalletPreview>(
        `/api/admin/wallets/${encodeURIComponent(trimmed)}`
      )
        .then((res) => {
          if (res && typeof res.creditBalance === "string") {
            setWalletPreview(res);
          } else {
            setWalletPreview(null);
          }
        })
        .catch(() => setWalletPreview(null));
    }, 350);
    return () => clearTimeout(timer);
  }, [customerPhone, open]);

  function resetForm() {
    setCustomerName("");
    setCustomerPhone("");
    setShippingAddressLine("");
    setCity("");
    setArea("");
    setNotes("");
    setCustomShippingFee("");
    setVariantQuery("");
    setLines([]);
    setDiscountAmount("0");
    setCouponCode("");
    setInternalNotes("");
    setWalletCreditToUse("0");
    setCoinsToRedeem("0");
    setPaymentMethod("cod");
    setPaymentStatus("unpaid");
    setWalletPreview(null);
    setError(null);
  }

  function addVariant(v: VariantOption) {
    setLines((prev) => {
      const existing = prev.find((l) => l.variant.variantId === v.variantId);
      if (existing) {
        return prev.map((l) =>
          l.variant.variantId === v.variantId
            ? { ...l, quantity: l.quantity + 1 }
            : l
        );
      }
      return [...prev, { variant: v, quantity: 1 }];
    });
    setVariantQuery("");
  }

  function updateQty(variantId: string, delta: number) {
    setLines((prev) =>
      prev
        .map((l) =>
          l.variant.variantId === variantId
            ? { ...l, quantity: l.quantity + delta }
            : l
        )
        .filter((l) => l.quantity > 0)
    );
  }

  function removeLine(variantId: string) {
    setLines((prev) => prev.filter((l) => l.variant.variantId !== variantId));
  }

  const sym = options?.currencySymbol ?? "৳";
  const coinVal = options?.coinRedemptionValue ?? 1;

  const subtotal = React.useMemo(
    () =>
      Math.round(
        lines.reduce((sum, l) => sum + l.variant.unitPrice * l.quantity, 0) * 100
      ) / 100,
    [lines]
  );

  const selectedZone = React.useMemo(
    () => options?.shippingZones.find((z) => z.id === shippingZoneId) ?? null,
    [options, shippingZoneId]
  );

  const computedShipping = React.useMemo(() => {
    if (customShippingFee.trim() !== "") {
      const parsed = Number.parseFloat(customShippingFee);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    }
    if (!selectedZone) return 0;
    if (
      selectedZone.freeAboveAmount !== null &&
      subtotal >= selectedZone.freeAboveAmount
    ) {
      return 0;
    }
    return selectedZone.baseFee;
  }, [customShippingFee, selectedZone, subtotal]);

  const discountNum = Math.max(0, Number.parseFloat(discountAmount) || 0);
  const creditNum = Math.max(0, Number.parseFloat(walletCreditToUse) || 0);
  const coinsInt = Math.max(0, Math.floor(Number(coinsToRedeem) || 0));
  const coinDiscountNum = Math.round(coinsInt * coinVal * 100) / 100;

  const grandTotal = Math.max(
    0,
    Math.round(
      (subtotal + computedShipping - discountNum - creditNum - coinDiscountNum) *
        100
    ) / 100
  );

  const filteredVariants = React.useMemo(() => {
    if (!options) return [];
    const q = variantQuery.trim().toLowerCase();
    const list = q
      ? options.variants.filter(
          (v) =>
            v.productTitle.toLowerCase().includes(q) ||
            v.variantLabel.toLowerCase().includes(q) ||
            v.sku.toLowerCase().includes(q)
        )
      : options.variants;
    return list.slice(0, 8);
  }, [options, variantQuery]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const phoneDigits = customerPhone.replace(/\D/g, "").length;
    if (phoneDigits !== 11) {
      setError("Phone number must be exactly 11 digits.");
      return;
    }

    if (lines.length === 0) {
      setError("Please add at least one product item.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await adminFetch<CreatedManualOrder>("/api/admin/orders", {
        method: "POST",
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          shippingAddressLine: shippingAddressLine.trim(),
          city: city.trim() || undefined,
          area: area.trim() || undefined,
          notes: notes.trim() || undefined,
          shippingZoneId: shippingZoneId || null,
          shippingFeeOverride:
            customShippingFee.trim() !== ""
              ? Number.parseFloat(customShippingFee)
              : null,
          discountAmount: discountNum,
          couponCode: couponCode.trim() || null,
          internalNotes: internalNotes.trim() || null,
          walletCreditToUse: creditNum,
          coinsToRedeem: coinsInt,
          paymentMethod,
          paymentStatus,
          orderStatus: "confirmed",
          items: lines.map((l) => ({
            variantId: l.variant.variantId,
            quantity: l.quantity,
          })),
        }),
      });
      resetForm();
      onCreated(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create order");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SlideOverDrawer
      open={open}
      onClose={onClose}
      size="lg"
      title="Create Manual Order"
      subtitle="Create phone, WhatsApp, Messenger, or walk-in orders with live stock deduction"
    >
      <form
        id="create-manual-order-form"
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-6"
      >
        {error ? (
          <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300">
            {error}
          </div>
        ) : null}

        {/* 1. Customer & Shipping */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              1. Customer &amp; Delivery
            </h3>
            {walletPreview ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                <Wallet className="size-3" />
                Credit: {sym}
                {walletPreview.creditBalance} · Coins:{" "}
                {walletPreview.coinBalance}
              </span>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Customer Name *
              </label>
              <Input
                required
                placeholder="e.g. Tanvir Ahmed"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Phone Number *
              </label>
              {(() => {
                const digits = customerPhone.replace(/\D/g, "").length;
                const invalidPhone =
                  customerPhone.trim().length > 0 && digits !== 11;
                return (
                  <>
                    <Input
                      required
                      type="tel"
                      inputMode="tel"
                      minLength={11}
                      maxLength={32}
                      placeholder="e.g. 01711000000"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      aria-invalid={invalidPhone}
                      className={
                        invalidPhone
                          ? "border-rose-500/70 focus-visible:ring-rose-500/40"
                          : ""
                      }
                    />
                    {invalidPhone ? (
                      <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        {digits < 11
                          ? `Enter at least 11 digits (${digits}/11)`
                          : `Phone number cannot exceed 11 digits (${digits}/11)`}
                      </p>
                    ) : null}
                  </>
                );
              })()}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-foreground">
              Full Shipping Address *
            </label>
            <Input
              required
              minLength={3}
              maxLength={500}
              placeholder="House, Road, Block, Landmark..."
              value={shippingAddressLine}
              onChange={(e) => setShippingAddressLine(e.target.value)}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                City
              </label>
              <Input
                placeholder="e.g. Dhaka"
                value={city}
                onChange={(e) => setCity(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Area / Thana
              </label>
              <Input
                placeholder="e.g. Dhanmondi"
                value={area}
                onChange={(e) => setArea(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Shipping Zone
              </label>
              <Select
                value={shippingZoneId}
                onChange={(e) => setShippingZoneId(e.target.value)}
              >
                <option value="">No Zone (Manual / Pickup)</option>
                {options?.shippingZones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name} ({sym}
                    {z.baseFee}
                    {z.freeAboveAmount !== null
                      ? ` · Free ≥ ${sym}${z.freeAboveAmount}`
                      : ""}
                    )
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Delivery Fee Override (Optional)
              </label>
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder={
                  selectedZone &&
                  selectedZone.freeAboveAmount !== null &&
                  subtotal >= selectedZone.freeAboveAmount
                    ? `Auto: FREE (Subtotal ≥ ${sym}${selectedZone.freeAboveAmount})`
                    : `Auto (${sym}${computedShipping})`
                }
                value={customShippingFee}
                onChange={(e) => setCustomShippingFee(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-foreground">
              Delivery Notes (Optional)
            </label>
            <Input
              placeholder="Call before delivery, fragile item, etc."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </section>

        {/* 2. Products & Line Items */}
        <section className="space-y-3 border-t border-border pt-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              2. Order Items
            </h3>
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
              {lines.length === 0
                ? "0 items selected"
                : `${lines.reduce((s, l) => s + l.quantity, 0)} unit(s) · ${sym}${subtotal.toLocaleString()}`}
            </span>
          </div>

          {/* Search Catalog */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
              <Input
                className="pr-8 pl-9"
                placeholder={
                  loadingOpts
                    ? "Loading catalog variants..."
                    : "Search product name, variant, or SKU to add..."
                }
                value={variantQuery}
                onChange={(e) => {
                  setVariantQuery(e.target.value);
                  if (!catalogOpen) setCatalogOpen(true);
                }}
              />
              {variantQuery ? (
                <button
                  type="button"
                  onClick={() => setVariantQuery("")}
                  aria-label="Clear search"
                  className="absolute top-2.5 right-2.5 rounded p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => setCatalogOpen((prev) => !prev)}
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-border bg-secondary/50 px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
            >
              {catalogOpen ? (
                <>
                  Hide Catalog <ChevronUp className="size-3.5" />
                </>
              ) : (
                <>
                  Browse Catalog <ChevronDown className="size-3.5" />
                </>
              )}
            </button>
          </div>

          {/* Catalog Picker (Muted Container, Clearly Labeled) */}
          {catalogOpen ? (
            <div className="overflow-hidden rounded-xl border border-dashed border-border bg-secondary/25">
              <div className="flex items-center justify-between border-b border-border/70 bg-secondary/40 px-3 py-1.5 text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
                <span>Catalog · Click a product to add</span>
                <span className="font-mono">
                  {filteredVariants.length} shown
                </span>
              </div>
              <div className="max-h-44 divide-y divide-border/60 overflow-y-auto">
                {filteredVariants.length === 0 ? (
                  <p className="px-3 py-4 text-center text-xs text-muted-foreground">
                    {loadingOpts
                      ? "Loading products..."
                      : "No matching active variants found"}
                  </p>
                ) : (
                  filteredVariants.map((v) => {
                    const outOfStock = !v.isPreorder && v.availableQty <= 0;
                    const inCart = lines.find(
                      (l) => l.variant.variantId === v.variantId
                    );
                    const lowStock =
                      !v.isPreorder && v.availableQty > 0 && v.availableQty <= 5;
                    return (
                      <button
                        key={v.variantId}
                        type="button"
                        disabled={outOfStock}
                        onClick={() => addVariant(v)}
                        className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs transition-colors hover:bg-secondary/70 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer ${
                          inCart ? "bg-emerald-500/5" : ""
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate font-medium text-foreground">
                              {v.productTitle}
                            </p>
                            <span className="truncate text-[11px] text-muted-foreground">
                              · {v.variantLabel}
                            </span>
                            {inCart ? (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                <Check className="size-2.5" /> In order (
                                {inCart.quantity})
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-0.5 font-mono text-[10.5px] text-muted-foreground">
                            {v.sku} ·{" "}
                            <span
                              className={
                                outOfStock
                                  ? "font-semibold text-rose-600 dark:text-rose-400"
                                  : lowStock
                                    ? "font-medium text-amber-600 dark:text-amber-400"
                                    : v.isPreorder
                                      ? "text-sky-600 dark:text-sky-400"
                                      : ""
                              }
                            >
                              {v.isPreorder
                                ? "Pre-order"
                                : outOfStock
                                  ? "Out of stock"
                                  : `${v.availableQty} in stock`}
                            </span>
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="font-mono font-semibold tabular-nums text-foreground">
                            {sym}
                            {v.unitPrice.toLocaleString()}
                          </span>
                          <span className="inline-flex items-center gap-0.5 rounded-md border border-border bg-card px-2 py-1 text-[11px] font-medium text-foreground shadow-2xs">
                            <Plus className="size-3" />
                            {inCart ? "1" : "Add"}
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          ) : null}

          {/* Selected Cart Lines (Elevated Order Summary Card) */}
          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
            <div className="flex items-center justify-between border-b border-border bg-secondary/30 px-3 py-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-foreground">
                <ShoppingBag className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                In This Order ({lines.length})
              </span>
              <span className="font-mono font-semibold tabular-nums text-foreground">
                Subtotal: {sym}
                {subtotal.toLocaleString()}
              </span>
            </div>

            {lines.length === 0 ? (
              <p className="px-3 py-5 text-center text-xs text-muted-foreground">
                No items added yet — search or click a product above to add it to this order.
              </p>
            ) : (
              <div className="divide-y divide-border/70">
                {lines.map((line) => (
                  <div
                    key={line.variant.variantId}
                    className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-foreground">
                        {line.variant.productTitle}
                      </p>
                      <p className="font-mono text-[10.5px] text-muted-foreground">
                        {line.variant.variantLabel} · {sym}
                        {line.variant.unitPrice.toLocaleString()} each
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <div className="inline-flex items-center rounded-lg border border-border bg-secondary/40">
                        <button
                          type="button"
                          onClick={() => updateQty(line.variant.variantId, -1)}
                          className="p-1.5 text-muted-foreground hover:text-foreground cursor-pointer"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="size-3" />
                        </button>
                        <span className="min-w-6 text-center font-mono text-xs font-semibold tabular-nums text-foreground">
                          {line.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(line.variant.variantId, 1)}
                          className="p-1.5 text-muted-foreground hover:text-foreground cursor-pointer"
                          aria-label="Increase quantity"
                        >
                          <Plus className="size-3" />
                        </button>
                      </div>

                      <span className="w-20 text-right font-mono font-semibold tabular-nums text-foreground">
                        {sym}
                        {(
                          line.variant.unitPrice * line.quantity
                        ).toLocaleString()}
                      </span>

                      <button
                        type="button"
                        onClick={() => removeLine(line.variant.variantId)}
                        className="rounded-md p-1 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                        aria-label="Remove item"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 3. Payment & Discounts */}
        <section className="space-y-3 border-t border-border pt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            3. Payment &amp; Discounts
          </h3>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Promo / Coupon Code (Optional)
              </label>
              <Input
                placeholder="e.g. WELCOME10"
                className="font-mono uppercase"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Internal Staff Note (Hidden from customer)
              </label>
              <Input
                placeholder="e.g. Confirmed via WhatsApp call"
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Manual Discount ({sym})
              </label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Store Credit ({sym})
              </label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={walletCreditToUse}
                onChange={(e) => setWalletCreditToUse(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Redeem Coins (pts)
              </label>
              <Input
                type="number"
                min="0"
                step="1"
                value={coinsToRedeem}
                onChange={(e) => setCoinsToRedeem(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Payment Method
              </label>
              <Select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(
                    e.target.value as "cod" | "online" | "hybrid"
                  )
                }
              >
                <option value="cod">Cash on Delivery (COD)</option>
                <option value="online">Online / bKash / Card</option>
                <option value="hybrid">Hybrid</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Payment Status
              </label>
              <Select
                value={paymentStatus}
                onChange={(e) =>
                  setPaymentStatus(
                    e.target.value as
                      | "unpaid"
                      | "paid"
                      | "pending_delivery_fee"
                  )
                }
              >
                <option value="unpaid">Unpaid (COD)</option>
                <option value="paid">Paid</option>
                <option value="pending_delivery_fee">
                  Pending Delivery Fee
                </option>
              </Select>
            </div>
          </div>

          {/* Live Breakdown Summary */}
          <div className="space-y-1.5 rounded-xl border border-border bg-secondary/30 p-3.5 text-xs tabular-nums">
            <div className="flex justify-between text-muted-foreground">
              <span>Subtotal</span>
              <span className="font-mono text-foreground">
                {sym}
                {subtotal.toFixed(2)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-muted-foreground">
              <span>
                Delivery Fee
                {customShippingFee.trim() === "" &&
                selectedZone &&
                selectedZone.freeAboveAmount !== null &&
                subtotal >= selectedZone.freeAboveAmount ? (
                  <span className="ml-1.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                    (Free ≥ {sym}
                    {selectedZone.freeAboveAmount})
                  </span>
                ) : null}
              </span>
              <span className="flex items-center gap-2 font-mono text-foreground">
                {computedShipping > 0
                  ? `${sym}${computedShipping.toFixed(2)}`
                  : "FREE"}
                {customShippingFee.trim() === "" &&
                selectedZone &&
                selectedZone.baseFee > 0 &&
                computedShipping === 0 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setCustomShippingFee(String(selectedZone.baseFee))
                    }
                    className="rounded border border-border bg-card px-1.5 py-0.5 font-sans text-[10.5px] font-medium text-foreground hover:bg-secondary cursor-pointer"
                  >
                    Charge {sym}
                    {selectedZone.baseFee}
                  </button>
                ) : null}
              </span>
            </div>
            {discountNum > 0 ? (
              <div className="flex justify-between text-muted-foreground">
                <span>Manual Discount</span>
                <span className="font-mono text-rose-500">
                  -{sym}
                  {discountNum.toFixed(2)}
                </span>
              </div>
            ) : null}
            {creditNum > 0 ? (
              <div className="flex justify-between text-muted-foreground">
                <span>Store Credit</span>
                <span className="font-mono text-emerald-600 dark:text-emerald-400">
                  -{sym}
                  {creditNum.toFixed(2)}
                </span>
              </div>
            ) : null}
            {coinDiscountNum > 0 ? (
              <div className="flex justify-between text-muted-foreground">
                <span>Reward Coins ({coinsInt})</span>
                <span className="font-mono text-emerald-600 dark:text-emerald-400">
                  -{sym}
                  {coinDiscountNum.toFixed(2)}
                </span>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-border pt-2 text-sm font-semibold text-foreground">
              <span>Grand Total</span>
              <span className="font-mono">
                {sym}
                {grandTotal.toFixed(2)}
              </span>
            </div>
          </div>
        </section>

        {/* Sticky Action Footer */}
        <div className="sticky bottom-0 -mx-6 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card/95 px-6 py-3.5 backdrop-blur-md">
          <div className="text-xs">
            <span className="text-muted-foreground">Total Payable: </span>
            <span className="font-mono text-base font-bold tabular-nums text-foreground">
              {sym}
              {grandTotal.toLocaleString("en-US", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={submitting || lines.length === 0}
            >
              <ShoppingBag className="size-3.5" />
              {submitting ? "Creating..." : "Create Order"}
            </Button>
          </div>
        </div>
      </form>
    </SlideOverDrawer>
  );
}
