"use client";

import * as React from "react";
import { Copy, Pencil, Plus, Ticket } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FloatingInput, Input, Select } from "@/components/ui/input";
import { ConfirmDeleteButton } from "@/components/admin/confirm-delete-button";
import { useToast } from "@/components/admin/toast";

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

export default function AdminCouponsPage() {
  const toast = useToast();
  const [coupons, setCoupons] = React.useState<CouponRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [editingId, setEditingId] = React.useState<string | null>(null);

  const [form, setForm] = React.useState({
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
      setCoupons(await adminFetch<CouponRow[]>("/api/admin/coupons"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load coupons");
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

  function startEdit(c: CouponRow) {
    setEditingId(c.id);
    setForm({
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const payload = {
        code: form.code,
        description: form.description || null,
        discountType: form.discountType,
        discountValue: form.discountValue,
        minOrderAmount: form.minOrderAmount || "0.00",
        maxDiscountAmount: form.maxDiscountAmount || null,
        usageLimit: form.usageLimit ? Number.parseInt(form.usageLimit, 10) : null,
        startsAt: form.startsAt || null,
        endsAt: form.endsAt || null,
        isActive: form.isActive,
      };
      if (editingId) {
        await adminFetch(`/api/admin/coupons/${editingId}`, {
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
      resetForm();
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save coupon");
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Ticket className="size-4" />
            {editingId ? "Edit Coupon" : "Create Coupon"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
            <FloatingInput
              required
              label="Coupon Code * (e.g. EID20)"
              className="font-mono uppercase"
              value={form.code}
              onChange={(e) =>
                setForm({ ...form, code: e.target.value.toUpperCase() })
              }
            />
            <FloatingInput
              label="Description (optional)"
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
            />
            <div className="grid grid-cols-2 gap-2">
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
                <option value="fixed">Fixed (৳)</option>
              </Select>
              <FloatingInput
                required
                type="number"
                step="0.01"
                min="0"
                label={
                  form.discountType === "percentage"
                    ? "Value (%) *"
                    : "Value (৳) *"
                }
                value={form.discountValue}
                onChange={(e) =>
                  setForm({ ...form, discountValue: e.target.value })
                }
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <FloatingInput
                type="number"
                step="0.01"
                min="0"
                label="Min Order (৳)"
                value={form.minOrderAmount}
                onChange={(e) =>
                  setForm({ ...form, minOrderAmount: e.target.value })
                }
              />
              <FloatingInput
                type="number"
                step="0.01"
                min="0"
                label="Max Cap (৳)"
                value={form.maxDiscountAmount}
                onChange={(e) =>
                  setForm({ ...form, maxDiscountAmount: e.target.value })
                }
              />
            </div>
            <FloatingInput
              type="number"
              min="1"
              label="Usage Limit (blank = unlimited)"
              value={form.usageLimit}
              onChange={(e) => setForm({ ...form, usageLimit: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] text-muted-foreground">
                  Valid From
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
                  Expires On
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
              Active Coupon
            </label>
            <div className="flex gap-2">
              <Button type="submit" className="flex-1">
                {editingId ? (
                  "Save Changes"
                ) : (
                  <>
                    <Plus className="size-4" /> Create Coupon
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
                ? Math.min(100, Math.round((c.usedCount / c.usageLimit) * 100))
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
                      <p className="text-muted-foreground">{c.description}</p>
                    ) : null}
                    <div className="flex items-center gap-3 pt-0.5 text-[11px] tabular-nums text-muted-foreground">
                      <span>
                        Used: <strong className="text-foreground">{c.usedCount}</strong>
                        {c.usageLimit ? ` / ${c.usageLimit}` : " (unlimited)"}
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
                            err instanceof Error ? err.message : "Update failed"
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
                      onClick={() => startEdit(c)}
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
    </div>
  );
}
