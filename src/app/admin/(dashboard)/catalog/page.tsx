"use client";

import * as React from "react";
import { Download, Plus, Sparkles, Trash2, Upload } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { ImageUploader } from "@/components/admin/image-uploader";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";

type Tab = "products" | "categories" | "brands" | "reviews" | "bulk";

interface Category {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  isActive: boolean;
}

interface Brand {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  isActive: boolean;
}

interface AdminVariant {
  id: string;
  sku: string;
  optionValuesJson: Record<string, string>;
  price: string;
  costPrice: string;
  availableQty: number;
  reservedQty: number;
}

interface AdminProduct {
  id: string;
  title: string;
  slug: string;
  basePrice: string;
  categoryName: string;
  brandName: string | null;
  isActive: boolean;
  isPreorder: boolean;
  totalAvailableStock: number;
  variants: AdminVariant[];
}

interface AdminReview {
  id: string;
  productTitle: string;
  reviewerName: string;
  rating: number;
  comment: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
}

interface VariantDraft {
  sku: string;
  optionValues: Record<string, string>;
  price: string;
  costPrice: string;
  weightGrams: number;
  initialStock: number;
}

function buildMatrix(
  options: Array<{ name: string; rawValues: string }>,
  skuPrefix: string,
  basePrice: string,
  costPrice: string
): VariantDraft[] {
  const valid = options
    .map((o) => ({
      name: o.name.trim(),
      values: o.rawValues
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean),
    }))
    .filter((o) => o.name && o.values.length > 0);

  if (valid.length === 0) return [];

  let combos: Array<Record<string, string>> = [{}];
  for (const opt of valid) {
    const next: Array<Record<string, string>> = [];
    for (const combo of combos) {
      for (const val of opt.values) {
        next.push({ ...combo, [opt.name]: val });
      }
    }
    combos = next;
  }

  const prefix = (skuPrefix || "SKU")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .slice(0, 16);

  return combos.map((optionValues) => {
    const suffix = Object.values(optionValues)
      .map((v) => v.toUpperCase().replace(/[^A-Z0-9]+/g, "").slice(0, 6))
      .join("-");
    return {
      sku: `${prefix}-${suffix}`,
      optionValues,
      price: basePrice || "0.00",
      costPrice: costPrice || "0.00",
      weightGrams: 0,
      initialStock: 10,
    };
  });
}

export default function AdminCatalogPage() {
  const [tab, setTab] = React.useState<Tab>("products");

  React.useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("tab");
    if (
      param === "products" ||
      param === "categories" ||
      param === "brands" ||
      param === "reviews" ||
      param === "bulk"
    ) {
      setTab(param);
    }
  }, []);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const [categories, setCategories] = React.useState<Category[]>([]);
  const [brands, setBrands] = React.useState<Brand[]>([]);
  const [products, setProducts] = React.useState<AdminProduct[]>([]);
  const [reviews, setReviews] = React.useState<AdminReview[]>([]);

  // Category form
  const [catForm, setCatForm] = React.useState({
    name: "",
    parentId: "",
    seoTitle: "",
  });

  // Brand form
  const [brandForm, setBrandForm] = React.useState({
    name: "",
    logoUrl: "",
  });

  // Product form
  const [prodForm, setProdForm] = React.useState({
    title: "",
    categoryId: "",
    brandId: "",
    basePrice: "990.00",
    costPrice: "550.00",
    descriptionHtml: "",
    ogImageUrl: "",
    isPreorder: false,
  });
  const [optionDrafts, setOptionDrafts] = React.useState<
    Array<{ name: string; rawValues: string }>
  >([{ name: "Color", rawValues: "Black, Silver" }]);
  const [variantDrafts, setVariantDrafts] = React.useState<VariantDraft[]>([]);
  const [specDrafts, setSpecDrafts] = React.useState<
    Array<{ specKey: string; specValue: string }>
  >([]);

  // Bulk import state
  const [importResult, setImportResult] = React.useState<{
    totalRows: number;
    importedCount: number;
    updatedCount: number;
    errors: Array<{ row: number; message: string }>;
  } | null>(null);

  const loadAll = React.useCallback(async () => {
    setError(null);
    try {
      const [c, b, p, r] = await Promise.all([
        adminFetch<Category[]>("/api/admin/catalog/categories"),
        adminFetch<Brand[]>("/api/admin/catalog/brands"),
        adminFetch<AdminProduct[]>("/api/admin/catalog/products"),
        adminFetch<AdminReview[]>("/api/admin/catalog/reviews"),
      ]);
      setCategories(c);
      setBrands(b);
      setProducts(p);
      setReviews(r);
      if (c[0] && !prodForm.categoryId) {
        setProdForm((prev) => ({ ...prev, categoryId: prev.categoryId || c[0]!.id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load catalog");
    }
  }, [prodForm.categoryId]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function runAction(fn: () => Promise<void>, successMessage?: string) {
    setError(null);
    setNotice(null);
    try {
      await fn();
      if (successMessage) setNotice(successMessage);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operation failed");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-foreground">
          Catalog, Dynamic Variants &amp; Bulk Import
        </h1>
        <p className="text-[13.5px] text-muted-foreground">
          Manage hierarchical categories, brands, products with dynamic option matrices, specs, reviews, and CSV/XLSX bulk operations.
        </p>
      </div>

      <SegmentedTabs
        layoutId="catalog-tabs"
        value={tab}
        onChange={setTab}
        items={[
          { value: "products", label: "Products", count: products.length },
          { value: "categories", label: "Categories", count: categories.length },
          { value: "brands", label: "Brands", count: brands.length },
          { value: "reviews", label: "Reviews", count: reviews.length },
          { value: "bulk", label: "Bulk Import / Export" },
        ]}
      />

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

      {tab === "products" ? (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Create Product &amp; Variant Matrix</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    const cleanOptions = optionDrafts
                      .map((o, idx) => ({
                        name: o.name.trim(),
                        values: o.rawValues
                          .split(",")
                          .map((v) => v.trim())
                          .filter(Boolean),
                        sortOrder: idx,
                      }))
                      .filter((o) => o.name && o.values.length > 0);

                    const cleanSpecs = specDrafts
                      .filter((s) => s.specKey.trim() && s.specValue.trim())
                      .map((s, idx) => ({
                        specKey: s.specKey.trim(),
                        specValue: s.specValue.trim(),
                        sortOrder: idx,
                      }));

                    await adminFetch("/api/admin/catalog/products", {
                      method: "POST",
                      body: JSON.stringify({
                        title: prodForm.title,
                        categoryId: prodForm.categoryId,
                        brandId: prodForm.brandId || null,
                        basePrice: prodForm.basePrice,
                        costPrice: prodForm.costPrice || null,
                        descriptionHtml: prodForm.descriptionHtml,
                        ogImageUrl: prodForm.ogImageUrl || null,
                        isPreorder: prodForm.isPreorder,
                        options: cleanOptions,
                        variants: variantDrafts,
                        specs: cleanSpecs,
                      }),
                    });

                    setProdForm((prev) => ({
                      ...prev,
                      title: "",
                      descriptionHtml: "",
                      ogImageUrl: "",
                    }));
                    setVariantDrafts([]);
                    setSpecDrafts([]);
                  }, "Product created and stock initialized in default warehouse.");
                }}
              >
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Input
                    required
                    placeholder="Product Title"
                    value={prodForm.title}
                    onChange={(e) =>
                      setProdForm({ ...prodForm, title: e.target.value })
                    }
                  />
                  <Select
                    required
                    value={prodForm.categoryId}
                    onChange={(e) =>
                      setProdForm({ ...prodForm, categoryId: e.target.value })
                    }
                  >
                    <option value="">Select Category...</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                  <Select
                    value={prodForm.brandId}
                    onChange={(e) =>
                      setProdForm({ ...prodForm, brandId: e.target.value })
                    }
                  >
                    <option value="">No Brand</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </Select>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      required
                      placeholder="Base Price"
                      value={prodForm.basePrice}
                      onChange={(e) =>
                        setProdForm({ ...prodForm, basePrice: e.target.value })
                      }
                    />
                    <Input
                      placeholder="Cost Price"
                      value={prodForm.costPrice}
                      onChange={(e) =>
                        setProdForm({ ...prodForm, costPrice: e.target.value })
                      }
                    />
                  </div>
                </div>

                <Textarea
                  placeholder="Product Description (HTML or plain text)"
                  value={prodForm.descriptionHtml}
                  onChange={(e) =>
                    setProdForm({ ...prodForm, descriptionHtml: e.target.value })
                  }
                />

                <ImageUploader
                  folder="products"
                  value={prodForm.ogImageUrl}
                  onChange={(url) => setProdForm({ ...prodForm, ogImageUrl: url })}
                  label="Upload Product Cover Image (Auto WebP)"
                />

                <div className="rounded-2xl border border-border bg-secondary/40 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-foreground">
                      Dynamic Options &amp; Variant Matrix Generator
                    </p>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setOptionDrafts([...optionDrafts, { name: "", rawValues: "" }])
                        }
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Option
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          setVariantDrafts(
                            buildMatrix(
                              optionDrafts,
                              prodForm.title || "PROD",
                              prodForm.basePrice,
                              prodForm.costPrice
                            )
                          )
                        }
                      >
                        <Sparkles className="h-3.5 w-3.5" /> Generate Matrix
                      </Button>
                    </div>
                  </div>

                  {optionDrafts.map((opt, idx) => (
                    <div key={idx} className="grid grid-cols-3 gap-2">
                      <Input
                        placeholder="Option Name (e.g. Size)"
                        value={opt.name}
                        onChange={(e) => {
                          const next = [...optionDrafts];
                          next[idx] = { ...opt, name: e.target.value };
                          setOptionDrafts(next);
                        }}
                      />
                      <Input
                        className="col-span-2"
                        placeholder="Comma-separated values (e.g. S, M, L)"
                        value={opt.rawValues}
                        onChange={(e) => {
                          const next = [...optionDrafts];
                          next[idx] = { ...opt, rawValues: e.target.value };
                          setOptionDrafts(next);
                        }}
                      />
                    </div>
                  ))}

                  {variantDrafts.length > 0 ? (
                    <div className="overflow-x-auto rounded-xl border border-border bg-card">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-border bg-secondary/60 text-muted-foreground">
                          <tr>
                            <th className="px-3 py-2">Variant</th>
                            <th className="px-3 py-2">SKU</th>
                            <th className="px-3 py-2">Price</th>
                            <th className="px-3 py-2">Cost</th>
                            <th className="px-3 py-2">Initial Stock</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/70">
                          {variantDrafts.map((v, idx) => (
                            <tr key={idx}>
                              <td className="px-3 py-1.5 font-medium">
                                {Object.entries(v.optionValues)
                                  .map(([k, val]) => `${k}: ${val}`)
                                  .join(" / ")}
                              </td>
                              <td className="px-3 py-1.5">
                                <Input
                                  className="h-7 text-xs"
                                  value={v.sku}
                                  onChange={(e) => {
                                    const next = [...variantDrafts];
                                    next[idx] = { ...v, sku: e.target.value };
                                    setVariantDrafts(next);
                                  }}
                                />
                              </td>
                              <td className="px-3 py-1.5">
                                <Input
                                  className="h-7 w-24 text-xs"
                                  value={v.price}
                                  onChange={(e) => {
                                    const next = [...variantDrafts];
                                    next[idx] = { ...v, price: e.target.value };
                                    setVariantDrafts(next);
                                  }}
                                />
                              </td>
                              <td className="px-3 py-1.5">
                                <Input
                                  className="h-7 w-24 text-xs"
                                  value={v.costPrice}
                                  onChange={(e) => {
                                    const next = [...variantDrafts];
                                    next[idx] = { ...v, costPrice: e.target.value };
                                    setVariantDrafts(next);
                                  }}
                                />
                              </td>
                              <td className="px-3 py-1.5">
                                <Input
                                  type="number"
                                  min={0}
                                  className="h-7 w-20 text-xs"
                                  value={v.initialStock}
                                  onChange={(e) => {
                                    const next = [...variantDrafts];
                                    next[idx] = {
                                      ...v,
                                      initialStock: Number(e.target.value),
                                    };
                                    setVariantDrafts(next);
                                  }}
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground">
                      Custom Specifications (e.g. Warranty, Fabric)
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setSpecDrafts([...specDrafts, { specKey: "", specValue: "" }])
                      }
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Spec
                    </Button>
                  </div>
                  {specDrafts.map((s, idx) => (
                    <div key={idx} className="grid grid-cols-2 gap-2">
                      <Input
                        placeholder="Key (e.g. Material)"
                        value={s.specKey}
                        onChange={(e) => {
                          const next = [...specDrafts];
                          next[idx] = { ...s, specKey: e.target.value };
                          setSpecDrafts(next);
                        }}
                      />
                      <Input
                        placeholder="Value (e.g. 100% Cotton)"
                        value={s.specValue}
                        onChange={(e) => {
                          const next = [...specDrafts];
                          next[idx] = { ...s, specValue: e.target.value };
                          setSpecDrafts(next);
                        }}
                      />
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={prodForm.isPreorder}
                      onChange={(e) =>
                        setProdForm({ ...prodForm, isPreorder: e.target.checked })
                      }
                    />
                    Allow Pre-Order (sellable when stock = 0)
                  </label>
                  <Button type="submit" disabled={!prodForm.categoryId}>
                    <Plus className="h-4 w-4" /> Create Product
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Products &amp; Stock Levels</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {products.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No products yet. Create a category first, then add products above or use Bulk Import.
                </p>
              ) : (
                products.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-border bg-secondary/20 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-sm font-semibold text-foreground">
                          {p.title}
                        </span>
                        <span className="ml-2 font-mono text-xs text-muted-foreground">/{p.slug}</span>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          <Badge variant="secondary">{p.categoryName}</Badge>
                          {p.brandName ? (
                            <Badge variant="secondary">{p.brandName}</Badge>
                          ) : null}
                          <Badge variant="success">
                            Available: {p.totalAvailableStock}
                          </Badge>
                        </div>
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() =>
                          void runAction(async () => {
                            await adminFetch(`/api/admin/catalog/products/${p.id}`, {
                              method: "DELETE",
                            });
                          }, "Product deleted.")
                        }
                      >
                        <Trash2 className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </div>

                    <div className="grid gap-1.5 pt-1">
                      {p.variants.map((v) => (
                        <div
                          key={v.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-secondary/60 px-3 py-1.5 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <code className="font-mono font-medium text-foreground">{v.sku}</code>
                            <span className="text-muted-foreground">
                              {Object.entries(v.optionValuesJson)
                                .map(([k, val]) => `${k}:${val}`)
                                .join(" · ") || "Default"}
                            </span>
                            <span className="font-medium tabular-nums text-foreground">
                              ৳{v.price} (Cost ৳{v.costPrice})
                            </span>
                          </div>
                          <div className="flex items-center gap-2 tabular-nums text-muted-foreground">
                            <span>
                              Avail: <strong className="text-foreground">{v.availableQty}</strong> · Res:{" "}
                              <strong className="text-foreground">{v.reservedQty}</strong>
                            </span>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-6 px-2 text-[11px]"
                              onClick={() =>
                                void runAction(async () => {
                                  await adminFetch(
                                    "/api/admin/catalog/inventory/adjust",
                                    {
                                      method: "POST",
                                      body: JSON.stringify({
                                        variantId: v.id,
                                        mode: "delta",
                                        quantity: 5,
                                        note: "Quick +5 restock from admin",
                                      }),
                                    }
                                  );
                                }, `Added +5 stock to ${v.sku}.`)
                              }
                            >
                              +5 Stock
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === "categories" ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Add Category</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await adminFetch("/api/admin/catalog/categories", {
                      method: "POST",
                      body: JSON.stringify({
                        name: catForm.name,
                        parentId: catForm.parentId || null,
                        seoTitle: catForm.seoTitle || null,
                      }),
                    });
                    setCatForm({ name: "", parentId: "", seoTitle: "" });
                  }, "Category created.");
                }}
              >
                <Input
                  required
                  placeholder="Category Name (e.g. Footwear)"
                  value={catForm.name}
                  onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                />
                <Select
                  value={catForm.parentId}
                  onChange={(e) => setCatForm({ ...catForm, parentId: e.target.value })}
                >
                  <option value="">Top-Level Category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      Parent: {c.name}
                    </option>
                  ))}
                </Select>
                <Input
                  placeholder="SEO Title (optional)"
                  value={catForm.seoTitle}
                  onChange={(e) => setCatForm({ ...catForm, seoTitle: e.target.value })}
                />
                <Button type="submit" className="w-full">
                  <Plus className="h-4 w-4" /> Create Category
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Categories</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {categories.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-xl border border-border bg-secondary/40 px-3 py-2 text-sm"
                >
                  <div>
                    <span className="font-medium text-foreground">{c.name}</span>
                    <span className="ml-2 font-mono text-xs text-muted-foreground">/{c.slug}</span>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() =>
                      void runAction(async () => {
                        await adminFetch(`/api/admin/catalog/categories/${c.id}`, {
                          method: "DELETE",
                        });
                      }, "Category deleted.")
                    }
                  >
                    <Trash2 className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === "brands" ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Add Brand</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await adminFetch("/api/admin/catalog/brands", {
                      method: "POST",
                      body: JSON.stringify({
                        name: brandForm.name,
                        logoUrl: brandForm.logoUrl || null,
                      }),
                    });
                    setBrandForm({ name: "", logoUrl: "" });
                  }, "Brand created.");
                }}
              >
                <Input
                  required
                  placeholder="Brand Name"
                  value={brandForm.name}
                  onChange={(e) => setBrandForm({ ...brandForm, name: e.target.value })}
                />
                <ImageUploader
                  folder="brands"
                  value={brandForm.logoUrl}
                  onChange={(url) => setBrandForm({ ...brandForm, logoUrl: url })}
                  label="Upload Brand Logo (WebP)"
                />
                <Button type="submit" className="w-full">
                  <Plus className="h-4 w-4" /> Create Brand
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Brands</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {brands.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-xl border border-border bg-secondary/40 px-3 py-2 text-sm"
                >
                  <div>
                    <span className="font-medium text-foreground">{b.name}</span>
                    <span className="ml-2 font-mono text-xs text-muted-foreground">/{b.slug}</span>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() =>
                      void runAction(async () => {
                        await adminFetch(`/api/admin/catalog/brands/${b.id}`, {
                          method: "DELETE",
                        });
                      }, "Brand deleted.")
                    }
                  >
                    <Trash2 className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === "reviews" ? (
        <Card>
          <CardHeader>
            <CardTitle>Review Moderation Queue</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {reviews.length === 0 ? (
              <p className="text-xs text-muted-foreground">No reviews submitted yet.</p>
            ) : (
              reviews.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary/40 p-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-foreground">
                        {r.productTitle}
                      </span>
                      <Badge variant="secondary">{r.rating} / 5</Badge>
                      <Badge
                        variant={
                          r.status === "approved"
                            ? "success"
                            : r.status === "rejected"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {r.status}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground">
                      <strong className="text-foreground">{r.reviewerName}:</strong> {r.comment}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void runAction(async () => {
                          await adminFetch(`/api/admin/catalog/reviews/${r.id}`, {
                            method: "PATCH",
                            body: JSON.stringify({ status: "approved" }),
                          });
                        }, "Review approved.")
                      }
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void runAction(async () => {
                          await adminFetch(`/api/admin/catalog/reviews/${r.id}`, {
                            method: "PATCH",
                            body: JSON.stringify({ status: "rejected" }),
                          });
                        }, "Review rejected.")
                      }
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "bulk" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Bulk Import (.csv / .xlsx)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs text-muted-foreground">
              <p>
                Columns: <code>title</code>, <code>slug</code>,{" "}
                <code>category_slug</code>, <code>brand_slug</code>,{" "}
                <code>sku</code>, <code>price</code>, <code>cost_price</code>,{" "}
                <code>stock</code>, <code>weight_grams</code>,{" "}
                <code>options_json</code>.
              </p>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-secondary px-4 py-2 text-xs font-medium text-foreground hover:bg-accent">
                <Upload className="h-4 w-4" />
                Choose CSV or XLSX File
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    await runAction(async () => {
                      const fd = new FormData();
                      fd.append("file", file);
                      const summary = await adminFetch<{
                        totalRows: number;
                        importedCount: number;
                        updatedCount: number;
                        errors: Array<{ row: number; message: string }>;
                      }>("/api/admin/catalog/import", {
                        method: "POST",
                        body: fd,
                      });
                      setImportResult(summary);
                    }, "Bulk import processed.");
                  }}
                />
              </label>

              {importResult ? (
                <div className="rounded-xl border border-border bg-secondary/60 p-3 space-y-1 text-foreground">
                  <p>
                    Total: <strong>{importResult.totalRows}</strong> · Imported:{" "}
                    <strong>{importResult.importedCount}</strong> · Updated:{" "}
                    <strong>{importResult.updatedCount}</strong> · Errors:{" "}
                    <strong>{importResult.errors.length}</strong>
                  </p>
                  {importResult.errors.map((err, i) => (
                    <p key={i} className="text-rose-600 dark:text-rose-400">
                      Row {err.row}: {err.message}
                    </p>
                  ))}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Bulk Export Catalog</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs text-muted-foreground">
              <p>
                Download all products, variants, SKUs, prices, cost prices, and default warehouse stock levels.
              </p>
              <div className="flex gap-2">
                <a href="/api/admin/catalog/export?format=csv">
                  <Button type="button" variant="outline" size="sm">
                    <Download className="h-3.5 w-3.5" /> Export CSV
                  </Button>
                </a>
                <a href="/api/admin/catalog/export?format=xlsx">
                  <Button type="button" variant="default" size="sm">
                    <Download className="h-3.5 w-3.5" /> Export XLSX
                  </Button>
                </a>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
