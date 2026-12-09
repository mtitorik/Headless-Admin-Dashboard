"use client";

import * as React from "react";
import { Layers, Pencil, Plus } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FloatingInput, Select, Textarea } from "@/components/ui/input";
import { BentoGrid } from "@/components/admin/bento-grid";
import { ConfirmDeleteButton } from "@/components/admin/confirm-delete-button";
import { useToast } from "@/components/admin/toast";

interface CollectionRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  badgeColor: string;
  sortOrder: number;
  isActive: boolean;
  productCount: number;
}

const BADGE_COLORS: Record<string, string> = {
  zinc: "bg-zinc-500/15 text-zinc-700 dark:text-zinc-300",
  emerald: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  sky: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  amber: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  rose: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  indigo: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
};

export default function AdminCollectionsPage() {
  const toast = useToast();
  const [rows, setRows] = React.useState<CollectionRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [form, setForm] = React.useState({
    name: "",
    description: "",
    badgeColor: "zinc",
    sortOrder: "0",
    isActive: true,
  });

  const load = React.useCallback(async () => {
    try {
      setRows(await adminFetch<CollectionRow[]>("/api/admin/catalog/collections"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load collections");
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
      name: "",
      description: "",
      badgeColor: "zinc",
      sortOrder: "0",
      isActive: true,
    });
  }

  function startEdit(c: CollectionRow) {
    setEditingId(c.id);
    setForm({
      name: c.name,
      description: c.description ?? "",
      badgeColor: c.badgeColor || "zinc",
      sortOrder: String(c.sortOrder ?? 0),
      isActive: c.isActive,
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const payload = {
        name: form.name,
        description: form.description || null,
        badgeColor: form.badgeColor,
        sortOrder: Number.parseInt(form.sortOrder, 10) || 0,
        isActive: form.isActive,
      };
      if (editingId) {
        await adminFetch(`/api/admin/catalog/collections/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        toast.success("Collection updated.");
      } else {
        await adminFetch("/api/admin/catalog/collections", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        toast.success("Collection created — now available in New Product.");
      }
      resetForm();
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save collection");
    }
  }

  return (
    <BentoGrid className="[&>*:first-child]:md:col-span-2 [&>*:first-child]:xl:col-span-4 [&>*:last-child]:md:col-span-4 [&>*:last-child]:xl:col-span-8">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Layers className="size-4" />
            {editingId ? "Edit Collection" : "New Collection / Badge"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
            <FloatingInput
              required
              label="Collection Name * (e.g. New Arrival)"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <Textarea
              className="min-h-[72px]"
              placeholder="Short description (optional)"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2">
              <Select
                className="h-10"
                value={form.badgeColor}
                onChange={(e) =>
                  setForm({ ...form, badgeColor: e.target.value })
                }
              >
                <option value="zinc">Neutral</option>
                <option value="emerald">Emerald</option>
                <option value="sky">Sky Blue</option>
                <option value="amber">Amber</option>
                <option value="rose">Rose</option>
                <option value="indigo">Indigo</option>
              </Select>
              <FloatingInput
                type="number"
                label="Sort Order"
                value={form.sortOrder}
                onChange={(e) =>
                  setForm({ ...form, sortOrder: e.target.value })
                }
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) =>
                  setForm({ ...form, isActive: e.target.checked })
                }
              />
              Active (shows inside New Product &amp; Storefront)
            </label>
            <div className="flex gap-2">
              <Button type="submit" className="flex-1">
                {editingId ? (
                  "Save Changes"
                ) : (
                  <>
                    <Plus className="size-4" /> Create Collection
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
          <CardTitle>Storefront Collections ({rows.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-14 animate-pulse rounded-xl bg-secondary/50"
                />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              No collections created yet. Create tags like New Arrival, Featured Product, or Latest Drop.
            </p>
          ) : (
            rows.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary/35 px-3.5 py-2.5 text-sm"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        BADGE_COLORS[c.badgeColor] ?? BADGE_COLORS.zinc
                      }`}
                    >
                      {c.name}
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">
                      /{c.slug}
                    </span>
                    <Badge variant="secondary">
                      {c.productCount}{" "}
                      {c.productCount === 1 ? "product" : "products"}
                    </Badge>
                  </div>
                  {c.description ? (
                    <p className="text-xs text-muted-foreground">
                      {c.description}
                    </p>
                  ) : null}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await adminFetch(`/api/admin/catalog/collections/${c.id}`, {
                          method: "PATCH",
                          body: JSON.stringify({ isActive: !c.isActive }),
                        });
                        toast.success(
                          `${c.name} ${c.isActive ? "paused" : "activated"}.`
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
                    {c.isActive ? "Active" : "Inactive"}
                  </button>
                  <Button
                    size="icon"
                    variant="ghost"
                    title="Edit collection"
                    onClick={() => startEdit(c)}
                  >
                    <Pencil className="size-3.5 text-muted-foreground" />
                  </Button>
                  <ConfirmDeleteButton
                    title="Delete collection"
                    onConfirm={async () => {
                      try {
                        await adminFetch(`/api/admin/catalog/collections/${c.id}`, {
                          method: "DELETE",
                        });
                        toast.success("Collection deleted.");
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
  );
}
