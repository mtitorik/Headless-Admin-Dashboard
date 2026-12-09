"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Copy, Pencil, Percent, Plus, Ticket } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FloatingInput, Input, Select } from "@/components/ui/input";
import { BentoGrid } from "@/components/admin/bento-grid";
import { ConfirmDeleteButton } from "@/components/admin/confirm-delete-button";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";
import { useToast } from "@/components/admin/toast";

interface OfferRow {
  id: string;
  title: string;
  slug: string;
  offerType: "flash_sale" | "bundle" | "category_discount" | "bogo";
  discountType: "percentage" | "fixed";
  discountValue: string;
  badgeText: string | null;
  targetCategoryId: string | null;
  targetCollectionId: string | null;
  targetCategoryName: string | null;
  targetCollectionName: string | null;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
}

interface CouponRow {
  id: string;
  code: string;
  description: string | null;
  discountType: "percentage" | "fixed";
  discountValue: string;
  minOrderAmount: string;
  maxDiscountAmount: string | null;
  usageLimit: number | null;
  usedCount: number;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
}

interface SimpleOption {
  id: string;
  name: string;
}

const OFFER_TYPE_LABELS: Record<string, string> = {
  flash_sale: "Flash Sale",
  bundle: "Bundle Deal",
  category_discount: "Category Discount",
  bogo: "Buy One Get One",
};

export default function AdminOffersAndCouponsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();

  const urlTab = searchParams.get("tab") === "coupons" ? "coupons" : "offers";
  const [tab, setTab] = React.useState<"offers" | "coupons">(urlTab);

  React.useEffect(() => {
    setTab(urlTab);
  }, [urlTab]);

  const [offers, setOffers] = React.useState<OfferRow[]>([]);
  const [coupons, setCoupons] = React.useState<CouponRow[]>([]);
  const [categories, setCategories] = React.useState<SimpleOption[]>([]);
  const [collections, setCollections] = React.useState<SimpleOption[]>([]);
  const [loading, setLoading] = React.useState(true);

  // Offer form state
  const [editingOfferId, setEditingOfferId] = React.useState<string | null>(null);
  const [offerForm, setOfferForm] = React.useState({
    title: "",
    offerType: "flash_sale" as OfferRow["offerType"],
    discountType: "percentage" as "percentage" | "fixed",
    discountValue: "",
    badgeText: "",
    targetCategoryId: "",
    targetCollectionId: "",
    startsAt: "",
    endsAt: "",
    isActive: true,
  });

  // Coupon form state
  const [editingCouponId, setEditingCouponId] = React.useState<string | null>(null);
  const [couponForm, setCouponForm] = React.useState({
    code: "",
    description: "",
    discountType: "percentage" as "percentage" | "fixed",
    discountValue: "",
    minOrderAmount: "",
    maxDiscountAmount: "",
    usageLimit: "",
    startsAt: "",
    endsAt: "",
    isActive: true,
  });

  const load = React.useCallback(async () => {
    try {
      const [o, cp, c, cols] = await Promise.all([
        adminFetch<OfferRow[]>("/api/admin/offers"),
        adminFetch<CouponRow[]>("/api/admin/coupons"),
        adminFetch<SimpleOption[]>("/api/admin/catalog/categories"),
        adminFetch<SimpleOption[]>("/api/admin/catalog/collections"),
      ]);
      setOffers(o);
      setCoupons(cp);
      setCategories(c);
      setCollections(cols);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to load offers & coupons"
      );
    } finally {
      setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    void load();
  }, [load]);

  function switchTab(next: "offers" | "coupons") {
    setTab(next);
    router.replace(
      next === "coupons" ? "/admin/offers?tab=coupons" : "/admin/offers",
      { scroll: false }
    );
  }

  function resetOfferForm() {
    setEditingOfferId(null);
    setOfferForm({
      title: "",
      offerType: "flash_sale",
      discountType: "percentage",
      discountValue: "",
      badgeText: "",
      targetCategoryId: "",
      targetCollectionId: "",
      startsAt: "",
      endsAt: "",
      isActive: true,
    });
  }

  function startEditOffer(o: OfferRow) {
    setEditingOfferId(o.id);
    setOfferForm({
      title: o.title,
      offerType: o.offerType,
      discountType: o.discountType,
      discountValue: o.discountValue,
      badgeText: o.badgeText ?? "",
      targetCategoryId: o.targetCategoryId ?? "",
      targetCollectionId: o.targetCollectionId ?? "",
      startsAt: o.startsAt ? o.startsAt.slice(0, 10) : "",
      endsAt: o.endsAt ? o.endsAt.slice(0, 10) : "",
      isActive: o.isActive,
    });
  }

  async function handleOfferSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const payload = {
        title: offerForm.title,
        offerType: offerForm.offerType,
        discountType: offerForm.discountType,
        discountValue: offerForm.discountValue,
        badgeText: offerForm.badgeText || null,
        targetCategoryId: offerForm.targetCategoryId || null,
        targetCollectionId: offerForm.targetCollectionId || null,
        startsAt: offerForm.startsAt || null,
        endsAt: offerForm.endsAt || null,
        isActive: offerForm.isActive,
      };
      if (editingOfferId) {
        await adminFetch(`/api/admin/offers/${editingOfferId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        toast.success("Offer updated.");
      } else {
        await adminFetch("/api/admin/offers", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        toast.success("Offer created.");
      }
      resetOfferForm();
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save offer");
    }
  }

  function resetCouponForm() {
    setEditingCouponId(null);
    setCouponForm({
      code: "",
      description: "",
      discountType: "percentage",
      discountValue: "",
      minOrderAmount: "",
      maxDiscountAmount: "",
      usageLimit: "",
      startsAt: "",
      endsAt: "",
      isActive: true,
    });
  }

  function startEditCoupon(c: CouponRow) {
    setEditingCouponId(c.id);
    setCouponForm({
      code: c.code,
      description: c.description ?? "",
      discountType: c.discountType,
      discountValue: c.discountValue,
      minOrderAmount: c.minOrderAmount,
      maxDiscountAmount: c.maxDiscountAmount ?? "",
      usageLimit: c.usageLimit ? String(c.usageLimit) : "",
      startsAt: c.startsAt ? c.startsAt.slice(0, 10) : "",
      endsAt: c.endsAt ? c.endsAt.slice(0, 10) : "",
      isActive: c.isActive,
    });
  }

  async function handleCouponSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const payload = {
        code: couponForm.code,
        description: couponForm.description || null,
        discountType: couponForm.discountType,
        discountValue: couponForm.discountValue,
        minOrderAmount: couponForm.minOrderAmount || "0.00",
        maxDiscountAmount: couponForm.maxDiscountAmount || null,
        usageLimit: couponForm.usageLimit
          ? Number.parseInt(couponForm.usageLimit, 10)
          : null,
        startsAt: couponForm.startsAt || null,
        endsAt: couponForm.endsAt || null,
        isActive: couponForm.isActive,
      };
      if (editingCouponId) {
        await adminFetch(`/api/admin/coupons/${editingCouponId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        toast.success("Coupon updated.");
      } else {
        await adminFetch("/api/admin/coupons", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        toast.success("Coupon created.");
      }
      resetCouponForm();
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save coupon");
    }
  }

  return (
    <div className="space-y-5">
      <SegmentedTabs
        layoutId="offers-coupons-tabs"
        value={tab}
        onChange={switchTab}
        items={[
          { value: "offers", label: "Offers", count: offers.length },
          { value: "coupons", label: "Coupons", count: coupons.length },
        ]}
      />

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
        >
          {tab === "offers" ? (
        <BentoGrid className="[&>*:first-child]:md:col-span-2 [&>*:first-child]:xl:col-span-4 [&>*:last-child]:md:col-span-4 [&>*:last-child]:xl:col-span-8">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Percent className="size-4" />
                {editingOfferId ? "Edit Offer" : "Create Offer"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => void handleOfferSubmit(e)}
                className="space-y-3"
              >
                <FloatingInput
                  required
                  label="Offer Title * (e.g. Eid Flash Sale)"
                  value={offerForm.title}
                  onChange={(e) =>
                    setOfferForm({ ...offerForm, title: e.target.value })
                  }
                />
                <div className="grid grid-cols-2 gap-2">
                  <Select
                    className="h-10"
                    value={offerForm.offerType}
                    onChange={(e) =>
                      setOfferForm({
                        ...offerForm,
                        offerType: e.target.value as OfferRow["offerType"],
                      })
                    }
                  >
                    <option value="flash_sale">Flash Sale</option>
                    <option value="bundle">Bundle Deal</option>
                    <option value="category_discount">Category Discount</option>
                    <option value="bogo">BOGO</option>
                  </Select>
                  <Select
                    className="h-10"
                    value={offerForm.discountType}
                    onChange={(e) =>
                      setOfferForm({
                        ...offerForm,
                        discountType: e.target.value as "percentage" | "fixed",
                      })
                    }
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed Amount (৳)</option>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <FloatingInput
                    required
                    type="number"
                    step="0.01"
                    min="0"
                    label={
                      offerForm.discountType === "percentage"
                        ? "Discount (%) *"
                        : "Discount (৳) *"
                    }
                    value={offerForm.discountValue}
                    onChange={(e) =>
                      setOfferForm({
                        ...offerForm,
                        discountValue: e.target.value,
                      })
                    }
                  />
                  <FloatingInput
                    label="Badge Text (e.g. 20% OFF)"
                    value={offerForm.badgeText}
                    onChange={(e) =>
                      setOfferForm({ ...offerForm, badgeText: e.target.value })
                    }
                  />
                </div>
                <Select
                  className="h-10"
                  value={offerForm.targetCategoryId}
                  onChange={(e) =>
                    setOfferForm({
                      ...offerForm,
                      targetCategoryId: e.target.value,
                    })
                  }
                >
                  <option value="">All Categories (Storewide)</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      Category: {c.name}
                    </option>
                  ))}
                </Select>
                <Select
                  className="h-10"
                  value={offerForm.targetCollectionId}
                  onChange={(e) =>
                    setOfferForm({
                      ...offerForm,
                      targetCollectionId: e.target.value,
                    })
                  }
                >
                  <option value="">All Collections</option>
                  {collections.map((c) => (
                    <option key={c.id} value={c.id}>
                      Collection: {c.name}
                    </option>
                  ))}
                </Select>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-muted-foreground">
                      Start Date
                    </label>
                    <Input
                      type="date"
                      value={offerForm.startsAt}
                      onChange={(e) =>
                        setOfferForm({ ...offerForm, startsAt: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-muted-foreground">
                      End Date
                    </label>
                    <Input
                      type="date"
                      value={offerForm.endsAt}
                      onChange={(e) =>
                        setOfferForm({ ...offerForm, endsAt: e.target.value })
                      }
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={offerForm.isActive}
                    onChange={(e) =>
                      setOfferForm({ ...offerForm, isActive: e.target.checked })
                    }
                  />
                  Active Campaign
                </label>
                <div className="flex gap-2">
                  <Button type="submit" className="flex-1">
                    {editingOfferId ? (
                      "Save Changes"
                    ) : (
                      <>
                        <Plus className="size-4" /> Create Offer
                      </>
                    )}
                  </Button>
                  {editingOfferId ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={resetOfferForm}
                    >
                      Cancel
                    </Button>
                  ) : null}
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Active &amp; Scheduled Offers ({offers.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {loading ? (
                <div className="space-y-2">
                  {[1, 2].map((n) => (
                    <div
                      key={n}
                      className="h-16 animate-pulse rounded-xl bg-secondary/50"
                    />
                  ))}
                </div>
              ) : offers.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  No offers yet. Create a flash sale, bundle deal, or category discount on the left.
                </p>
              ) : (
                offers.map((o) => (
                  <div
                    key={o.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary/35 px-3.5 py-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">
                          {o.title}
                        </span>
                        <Badge variant="secondary">
                          {OFFER_TYPE_LABELS[o.offerType] ?? o.offerType}
                        </Badge>
                        <Badge variant="success">
                          {o.discountType === "percentage"
                            ? `${o.discountValue}% OFF`
                            : `৳${o.discountValue} OFF`}
                        </Badge>
                        {o.badgeText ? (
                          <Badge variant="secondary">{o.badgeText}</Badge>
                        ) : null}
                      </div>
                      <p className="text-muted-foreground">
                        Target:{" "}
                        <strong className="text-foreground">
                          {o.targetCategoryName ??
                            o.targetCollectionName ??
                            "Storewide"}
                        </strong>
                        {o.startsAt || o.endsAt
                          ? ` · ${o.startsAt?.slice(0, 10) ?? "Now"} → ${o.endsAt?.slice(0, 10) ?? "No End"}`
                          : ""}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await adminFetch(`/api/admin/offers/${o.id}`, {
                              method: "PATCH",
                              body: JSON.stringify({ isActive: !o.isActive }),
                            });
                            toast.success(
                              `${o.title} ${o.isActive ? "paused" : "activated"}.`
                            );
                            await load();
                          } catch (err) {
                            toast.error(
                              err instanceof Error ? err.message : "Update failed"
                            );
                          }
                        }}
                        className={`cursor-pointer rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                          o.isActive
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-secondary text-muted-foreground"
                        }`}
                      >
                        {o.isActive ? "Active" : "Paused"}
                      </button>
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Edit offer"
                        onClick={() => startEditOffer(o)}
                      >
                        <Pencil className="size-3.5 text-muted-foreground" />
                      </Button>
                      <ConfirmDeleteButton
                        title="Delete offer"
                        onConfirm={async () => {
                          try {
                            await adminFetch(`/api/admin/offers/${o.id}`, {
                              method: "DELETE",
                            });
                            toast.success("Offer deleted.");
                            await load();
                          } catch (err) {
                            toast.error(
                              err instanceof Error ? err.message : "Delete failed"
                            );
                          }
                        }}
                      />
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </BentoGrid>
      ) : (
        <BentoGrid className="[&>*:first-child]:md:col-span-2 [&>*:first-child]:xl:col-span-4 [&>*:last-child]:md:col-span-4 [&>*:last-child]:xl:col-span-8">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Ticket className="size-4" />
                {editingCouponId ? "Edit Coupon" : "Create Coupon"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => void handleCouponSubmit(e)}
                className="space-y-3"
              >
                <FloatingInput
                  required
                  label="Coupon Code * (e.g. EID20)"
                  className="font-mono uppercase"
                  value={couponForm.code}
                  onChange={(e) =>
                    setCouponForm({
                      ...couponForm,
                      code: e.target.value.toUpperCase(),
                    })
                  }
                />
                <FloatingInput
                  label="Description (optional)"
                  value={couponForm.description}
                  onChange={(e) =>
                    setCouponForm({
                      ...couponForm,
                      description: e.target.value,
                    })
                  }
                />
                <div className="grid grid-cols-2 gap-2">
                  <Select
                    className="h-10"
                    value={couponForm.discountType}
                    onChange={(e) =>
                      setCouponForm({
                        ...couponForm,
                        discountType: e.target.value as "percentage" | "fixed",
                      })
                    }
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed (৳)</option>
                  </Select>
                  <FloatingInput
                    required
                    type="number"
                    step="0.01"
                    min="0"
                    label={
                      couponForm.discountType === "percentage"
                        ? "Value (%) *"
                        : "Value (৳) *"
                    }
                    value={couponForm.discountValue}
                    onChange={(e) =>
                      setCouponForm({
                        ...couponForm,
                        discountValue: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <FloatingInput
                    type="number"
                    step="0.01"
                    min="0"
                    label="Min Order (৳)"
                    value={couponForm.minOrderAmount}
                    onChange={(e) =>
                      setCouponForm({
                        ...couponForm,
                        minOrderAmount: e.target.value,
                      })
                    }
                  />
                  <FloatingInput
                    type="number"
                    step="0.01"
                    min="0"
                    label="Max Cap (৳)"
                    value={couponForm.maxDiscountAmount}
                    onChange={(e) =>
                      setCouponForm({
                        ...couponForm,
                        maxDiscountAmount: e.target.value,
                      })
                    }
                  />
                </div>
                <FloatingInput
                  type="number"
                  min="1"
                  label="Usage Limit (blank = unlimited)"
                  value={couponForm.usageLimit}
                  onChange={(e) =>
                    setCouponForm({ ...couponForm, usageLimit: e.target.value })
                  }
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-muted-foreground">
                      Valid From
                    </label>
                    <Input
                      type="date"
                      value={couponForm.startsAt}
                      onChange={(e) =>
                        setCouponForm({
                          ...couponForm,
                          startsAt: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-muted-foreground">
                      Expires On
                    </label>
                    <Input
                      type="date"
                      value={couponForm.endsAt}
                      onChange={(e) =>
                        setCouponForm({ ...couponForm, endsAt: e.target.value })
                      }
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={couponForm.isActive}
                    onChange={(e) =>
                      setCouponForm({
                        ...couponForm,
                        isActive: e.target.checked,
                      })
                    }
                  />
                  Active Coupon
                </label>
                <div className="flex gap-2">
                  <Button type="submit" className="flex-1">
                    {editingCouponId ? (
                      "Save Changes"
                    ) : (
                      <>
                        <Plus className="size-4" /> Create Coupon
                      </>
                    )}
                  </Button>
                  {editingCouponId ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={resetCouponForm}
                    >
                      Cancel
                    </Button>
                  ) : null}
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Promo Coupons ({coupons.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {loading ? (
                <div className="space-y-2">
                  {[1, 2].map((n) => (
                    <div
                      key={n}
                      className="h-16 animate-pulse rounded-xl bg-secondary/50"
                    />
                  ))}
                </div>
              ) : coupons.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  No coupons created yet. Add your first promo code on the left.
                </p>
              ) : (
                coupons.map((c) => {
                  const usagePct = c.usageLimit
                    ? Math.min(
                        100,
                        Math.round((c.usedCount / c.usageLimit) * 100)
                      )
                    : null;
                  return (
                    <div
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary/35 px-3.5 py-3 text-xs"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            title="Click to copy code"
                            onClick={() => {
                              void navigator.clipboard?.writeText(c.code);
                              toast.info(`Copied coupon ${c.code}`);
                            }}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-0.5 font-mono text-xs font-bold tracking-wider text-foreground hover:bg-secondary"
                          >
                            {c.code}
                            <Copy className="size-3 text-muted-foreground" />
                          </button>
                          <Badge variant="success">
                            {c.discountType === "percentage"
                              ? `${c.discountValue}% OFF`
                              : `৳${c.discountValue} OFF`}
                          </Badge>
                          {Number(c.minOrderAmount) > 0 ? (
                            <Badge variant="secondary">
                              Min ৳{c.minOrderAmount}
                            </Badge>
                          ) : null}
                          {c.maxDiscountAmount ? (
                            <Badge variant="secondary">
                              Cap ৳{c.maxDiscountAmount}
                            </Badge>
                          ) : null}
                        </div>
                        {c.description ? (
                          <p className="text-muted-foreground">
                            {c.description}
                          </p>
                        ) : null}
                        <div className="flex items-center gap-3 pt-0.5 text-[11px] tabular-nums text-muted-foreground">
                          <span>
                            Used:{" "}
                            <strong className="text-foreground">
                              {c.usedCount}
                            </strong>
                            {c.usageLimit
                              ? ` / ${c.usageLimit}`
                              : " (unlimited)"}
                          </span>
                          {usagePct !== null ? (
                            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-secondary">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: `${usagePct}%` }}
                              />
                            </div>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await adminFetch(`/api/admin/coupons/${c.id}`, {
                                method: "PATCH",
                                body: JSON.stringify({ isActive: !c.isActive }),
                              });
                              toast.success(
                                `${c.code} ${c.isActive ? "paused" : "activated"}.`
                              );
                              await load();
                            } catch (err) {
                              toast.error(
                                err instanceof Error
                                  ? err.message
                                  : "Update failed"
                              );
                            }
                          }}
                          className={`cursor-pointer rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                            c.isActive
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-secondary text-muted-foreground"
                          }`}
                        >
                          {c.isActive ? "Active" : "Paused"}
                        </button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Edit coupon"
                          onClick={() => startEditCoupon(c)}
                        >
                          <Pencil className="size-3.5 text-muted-foreground" />
                        </Button>
                        <ConfirmDeleteButton
                          title="Delete coupon"
                          onConfirm={async () => {
                            try {
                              await adminFetch(`/api/admin/coupons/${c.id}`, {
                                method: "DELETE",
                              });
                              toast.success("Coupon deleted.");
                              await load();
                            } catch (err) {
                              toast.error(
                                err instanceof Error
                                  ? err.message
                                  : "Delete failed"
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
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
