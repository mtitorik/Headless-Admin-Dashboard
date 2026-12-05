"use client";

import * as React from "react";
import { Pencil, Percent, Plus } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FloatingInput, Input, Select } from "@/components/ui/input";
import { ConfirmDeleteButton } from "@/components/admin/confirm-delete-button";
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

export default function AdminOffersPage() {
  const toast = useToast();
  const [offers, setOffers] = React.useState<OfferRow[]>([]);
  const [categories, setCategories] = React.useState<SimpleOption[]>([]);
  const [collections, setCollections] = React.useState<SimpleOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [editingId, setEditingId] = React.useState<string | null>(null);

  const [form, setForm] = React.useState({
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

  const load = React.useCallback(async () => {
    try {
      const [o, c, cols] = await Promise.all([
        adminFetch<OfferRow[]>("/api/admin/offers"),
        adminFetch<SimpleOption[]>("/api/admin/catalog/categories"),
        adminFetch<SimpleOption[]>("/api/admin/catalog/collections"),
      ]);
      setOffers(o);
      setCategories(c);
      setCollections(cols);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load offers");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    void load();
  }, [load]);

  function resetForm() {
    setEditingId(null);
    setForm({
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

  function startEdit(o: OfferRow) {
    setEditingId(o.id);
    setForm({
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const payload = {
        title: form.title,
        offerType: form.offerType,
        discountType: form.discountType,
        discountValue: form.discountValue,
        badgeText: form.badgeText || null,
        targetCategoryId: form.targetCategoryId || null,
        targetCollectionId: form.targetCollectionId || null,
        startsAt: form.startsAt || null,
        endsAt: form.endsAt || null,
        isActive: form.isActive,
      };
      if (editingId) {
        await adminFetch(`/api/admin/offers/${editingId}`, {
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
      resetForm();
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save offer");
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Percent className="size-4" />
            {editingId ? "Edit Offer" : "Create Offer"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
            <FloatingInput
              required
              label="Offer Title * (e.g. Eid Flash Sale)"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2">
              <Select
                className="h-10"
                value={form.offerType}
                onChange={(e) =>
                  setForm({
                    ...form,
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
                value={form.discountType}
                onChange={(e) =>
                  setForm({
                    ...form,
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
                  form.discountType === "percentage"
                    ? "Discount (%) *"
                    : "Discount (৳) *"
                }
                value={form.discountValue}
                onChange={(e) =>
                  setForm({ ...form, discountValue: e.target.value })
                }
              />
              <FloatingInput
                label="Badge Text (e.g. 20% OFF)"
                value={form.badgeText}
                onChange={(e) =>
                  setForm({ ...form, badgeText: e.target.value })
                }
              />
            </div>
            <Select
              className="h-10"
              value={form.targetCategoryId}
              onChange={(e) =>
                setForm({ ...form, targetCategoryId: e.target.value })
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
              value={form.targetCollectionId}
              onChange={(e) =>
                setForm({ ...form, targetCollectionId: e.target.value })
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
                  value={form.startsAt}
                  onChange={(e) =>
                    setForm({ ...form, startsAt: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-muted-foreground">
                  End Date
                </label>
                <Input
                  type="date"
                  value={form.endsAt}
                  onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) =>
                  setForm({ ...form, isActive: e.target.checked })
                }
              />
              Active Campaign
            </label>
            <div className="flex gap-2">
              <Button type="submit" className="flex-1">
                {editingId ? (
                  "Save Changes"
                ) : (
                  <>
                    <Plus className="size-4" /> Create Offer
                  </>
                )}
              </Button>
              {editingId ? (
                <Button type="button" variant="outline" onClick={resetForm}>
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
                    onClick={() => startEdit(o)}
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
    </div>
  );
}
