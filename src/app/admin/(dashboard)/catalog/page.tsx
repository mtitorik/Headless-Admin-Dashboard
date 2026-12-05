"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Check,
  ChevronUp,
  CornerDownRight,
  Download,
  Minus,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { ImageUploader } from "@/components/admin/image-uploader";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";
import { SlideOverDrawer } from "@/components/admin/slide-over-drawer";

type Tab = "products" | "categories" | "brands" | "reviews" | "bulk";

interface Category {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  seoTitle?: string | null;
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
  categoryId: string;
  brandId: string | null;
  title: string;
  slug: string;
  descriptionHtml?: string;
  basePrice: string;
  costPrice?: string | null;
  ogImageUrl?: string | null;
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
    .replace(/^-|-$/g, "")
    .slice(0, 16) || "SKU";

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

function isValidTab(val: string | null): val is Tab {
  return (
    val === "products" ||
    val === "categories" ||
    val === "brands" ||
    val === "reviews" ||
    val === "bulk"
  );
}

export default function AdminCatalogPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlTab = searchParams.get("tab");
  const urlQuery = searchParams.get("q") ?? "";

  const [tab, setTab] = React.useState<Tab>(isValidTab(urlTab) ? urlTab : "products");

  // Sync tab & search query whenever sidebar or Command Palette updates URL params
  React.useEffect(() => {
    if (isValidTab(urlTab)) {
      setTab(urlTab);
    }
  }, [urlTab]);

  const [productSearch, setProductSearch] = React.useState(urlQuery);
  React.useEffect(() => {
    if (urlQuery) setProductSearch(urlQuery);
  }, [urlQuery]);

  const [categoryFilter, setCategoryFilter] = React.useState("");
  const [brandFilter, setBrandFilter] = React.useState("");
  const [showCreateProduct, setShowCreateProduct] = React.useState(false);

  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const [categories, setCategories] = React.useState<Category[]>([]);
  const [brands, setBrands] = React.useState<Brand[]>([]);
  const [products, setProducts] = React.useState<AdminProduct[]>([]);
  const [reviews, setReviews] = React.useState<AdminReview[]>([]);

  // Category create / edit form
  const [editingCatId, setEditingCatId] = React.useState<string | null>(null);
  const [catForm, setCatForm] = React.useState({
    name: "",
    parentId: "",
    seoTitle: "",
    isActive: true,
  });

  // Brand create / edit form
  const [editingBrandId, setEditingBrandId] = React.useState<string | null>(null);
  const [brandForm, setBrandForm] = React.useState({
    name: "",
    logoUrl: "",
    isActive: true,
  });

  // Product create form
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

  // Product edit drawer
  const [editingProduct, setEditingProduct] = React.useState<AdminProduct | null>(null);
  const [editProdForm, setEditProdForm] = React.useState({
    title: "",
    categoryId: "",
    brandId: "",
    basePrice: "",
    costPrice: "",
    descriptionHtml: "",
    ogImageUrl: "",
    isActive: true,
    isPreorder: false,
  });

  // Inline exact stock editor per variant
  const [stockDrafts, setStockDrafts] = React.useState<Record<string, string>>({});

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
      if (c[0]) {
        setProdForm((prev) => (prev.categoryId ? prev : { ...prev, categoryId: c[0]!.id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load catalog");
    }
  }, []);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  function handleTabChange(nextTab: Tab) {
    setTab(nextTab);
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", nextTab);
    if (nextTab !== "products") params.delete("q");
    router.replace(`/admin/catalog?${params.toString()}`, { scroll: false });
  }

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

  // Product counts per category and brand
  const productCountByCat = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) {
      map.set(p.categoryId, (map.get(p.categoryId) ?? 0) + 1);
    }
    return map;
  }, [products]);

  const productCountByBrand = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) {
      if (p.brandId) map.set(p.brandId, (map.get(p.brandId) ?? 0) + 1);
    }
    return map;
  }, [products]);

  // Hierarchical category ordering (parents first, children indented underneath)
  const orderedCategories = React.useMemo(() => {
    const byId = new Map(categories.map((c) => [c.id, c]));
    const roots = categories.filter((c) => !c.parentId || !byId.has(c.parentId));
    const result: Array<{ cat: Category; depth: number; parentName: string | null }> = [];

    function visit(cat: Category, depth: number, parentName: string | null) {
      result.push({ cat, depth, parentName });
      const children = categories.filter((c) => c.parentId === cat.id);
      for (const child of children) {
        visit(child, depth + 1, cat.name);
      }
    }

    for (const r of roots) {
      visit(r, 0, null);
    }
    return result;
  }, [categories]);

  // Filtered products
  const filteredProducts = React.useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter && p.categoryId !== categoryFilter) return false;
      if (brandFilter && p.brandId !== brandFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.variants.some((v) => v.sku.toLowerCase().includes(q))
      );
    });
  }, [products, productSearch, categoryFilter, brandFilter]);

  function openEditProduct(p: AdminProduct) {
    setEditingProduct(p);
    setEditProdForm({
      title: p.title,
      categoryId: p.categoryId,
      brandId: p.brandId ?? "",
      basePrice: p.basePrice,
      costPrice: p.costPrice ?? "",
      descriptionHtml: p.descriptionHtml ?? "",
      ogImageUrl: p.ogImageUrl ?? "",
      isActive: p.isActive,
      isPreorder: p.isPreorder,
    });
  }

  function startEditCategory(c: Category) {
    setEditingCatId(c.id);
    setCatForm({
      name: c.name,
      parentId: c.parentId ?? "",
      seoTitle: c.seoTitle ?? "",
      isActive: c.isActive,
    });
  }

  function cancelEditCategory() {
    setEditingCatId(null);
    setCatForm({ name: "", parentId: "", seoTitle: "", isActive: true });
  }

  function startEditBrand(b: Brand) {
    setEditingBrandId(b.id);
    setBrandForm({
      name: b.name,
      logoUrl: b.logoUrl ?? "",
      isActive: b.isActive,
    });
  }

  function cancelEditBrand() {
    setEditingBrandId(null);
    setBrandForm({ name: "", logoUrl: "", isActive: true });
  }

  const autoPreviewCount = React.useMemo(() => {
    if (variantDrafts.length > 0) return variantDrafts.length;
    return buildMatrix(
      optionDrafts,
      prodForm.title || "PROD",
      prodForm.basePrice,
      prodForm.costPrice
    ).length;
  }, [variantDrafts.length, optionDrafts, prodForm.title, prodForm.basePrice, prodForm.costPrice]);

  return (
    <div className="space-y-5">
      {tab !== "reviews" ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {tab === "products" || tab === "bulk" ? (
            <SegmentedTabs
              layoutId="catalog-products-tabs"
              value={tab}
              onChange={handleTabChange}
              items={[
                { value: "products", label: "Products", count: products.length },
                { value: "bulk", label: "Bulk Import / Export" },
              ]}
            />
          ) : (
            <SegmentedTabs
              layoutId="catalog-taxonomy-tabs"
              value={tab}
              onChange={handleTabChange}
              items={[
                {
                  value: "categories",
                  label: "Categories",
                  count: categories.length,
                },
                { value: "brands", label: "Brands", count: brands.length },
              ]}
            />
          )}

          {tab === "products" ? (
            <Button
              size="sm"
              onClick={() => setShowCreateProduct((prev) => !prev)}
            >
              {showCreateProduct ? (
                <>
                  <ChevronUp className="size-3.5" /> Hide New Product Form
                </>
              ) : (
                <>
                  <Plus className="size-3.5" /> New Product
                </>
              )}
            </Button>
          ) : null}
        </div>
      ) : null}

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

      {/* ===================== PRODUCTS & VARIANTS TAB ===================== */}
      {tab === "products" ? (
        <div className="space-y-5">
          {showCreateProduct ? (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Create Product &amp; Variant Matrix</CardTitle>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() => setShowCreateProduct(false)}
                >
                  <X className="size-4" />
                </Button>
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

                      // Auto-generate variant matrix if user entered options without clicking Generate Matrix
                      const effectiveVariants =
                        variantDrafts.length > 0
                          ? variantDrafts
                          : cleanOptions.length > 0
                            ? buildMatrix(
                                optionDrafts,
                                prodForm.title || "PROD",
                                prodForm.basePrice,
                                prodForm.costPrice
                              )
                            : [];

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
                          variants: effectiveVariants,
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
                      setShowCreateProduct(false);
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
                      {orderedCategories.map(({ cat, depth }) => (
                        <option key={cat.id} value={cat.id}>
                          {depth > 0 ? `${"— ".repeat(depth)}${cat.name}` : cat.name}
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

                  <div className="space-y-3 rounded-2xl border border-border bg-secondary/40 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-semibold text-foreground">
                          Dynamic Options &amp; Variant Matrix
                        </p>
                        {autoPreviewCount > 0 ? (
                          <Badge variant="secondary">
                            {autoPreviewCount} variant(s)
                          </Badge>
                        ) : null}
                      </div>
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
                      <div key={idx} className="flex items-center gap-2">
                        <Input
                          className="w-1/3"
                          placeholder="Option Name (e.g. Size)"
                          value={opt.name}
                          onChange={(e) => {
                            const next = [...optionDrafts];
                            next[idx] = { ...opt, name: e.target.value };
                            setOptionDrafts(next);
                          }}
                        />
                        <Input
                          className="flex-1"
                          placeholder="Comma-separated values (e.g. S, M, L)"
                          value={opt.rawValues}
                          onChange={(e) => {
                            const next = [...optionDrafts];
                            next[idx] = { ...opt, rawValues: e.target.value };
                            setOptionDrafts(next);
                          }}
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          title="Remove option"
                          onClick={() =>
                            setOptionDrafts(optionDrafts.filter((_, i) => i !== idx))
                          }
                        >
                          <X className="size-3.5 text-muted-foreground" />
                        </Button>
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
                              <th className="w-10 px-2 py-2" />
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
                                    className="h-7 text-xs font-mono"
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
                                <td className="px-2 py-1.5 text-right">
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    className="size-7"
                                    title="Remove variant"
                                    onClick={() =>
                                      setVariantDrafts(
                                        variantDrafts.filter((_, i) => i !== idx)
                                      )
                                    }
                                  >
                                    <X className="size-3.5 text-muted-foreground" />
                                  </Button>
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
                      <div key={idx} className="flex items-center gap-2">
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
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          title="Remove specification"
                          onClick={() =>
                            setSpecDrafts(specDrafts.filter((_, i) => i !== idx))
                          }
                        >
                          <X className="size-3.5 text-muted-foreground" />
                        </Button>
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
          ) : null}

          {/* Filter & Search Bar */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search products by title, slug, or variant SKU..."
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
              />
            </div>
            <Select
              className="w-44"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="">All Categories</option>
              {orderedCategories.map(({ cat, depth }) => (
                <option key={cat.id} value={cat.id}>
                  {depth > 0 ? `${"— ".repeat(depth)}${cat.name}` : cat.name}
                </option>
              ))}
            </Select>
            <Select
              className="w-40"
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
            >
              <option value="">All Brands</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
            {productSearch || categoryFilter || brandFilter ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setProductSearch("");
                  setCategoryFilter("");
                  setBrandFilter("");
                }}
              >
                Clear
              </Button>
            ) : null}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>
                Products &amp; Stock Levels ({filteredProducts.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {filteredProducts.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  {products.length === 0
                    ? "No products yet. Create a category first, then click New Product above."
                    : "No products match your search or filters."}
                </p>
              ) : (
                filteredProducts.map((p) => (
                  <div
                    key={p.id}
                    className="space-y-2.5 rounded-xl border border-border bg-secondary/20 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        {p.ogImageUrl ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={p.ogImageUrl}
                            alt={p.title}
                            className="size-11 shrink-0 rounded-lg border border-border object-cover"
                          />
                        ) : (
                          <div className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary text-xs font-semibold text-muted-foreground">
                            {p.title.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-semibold text-foreground">
                              {p.title}
                            </span>
                            <span className="font-mono text-xs text-muted-foreground">
                              /{p.slug}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            <Badge variant="secondary">{p.categoryName}</Badge>
                            {p.brandName ? (
                              <Badge variant="secondary">{p.brandName}</Badge>
                            ) : null}
                            <Badge
                              variant={
                                p.totalAvailableStock > 0 ? "success" : "danger"
                              }
                            >
                              Available: {p.totalAvailableStock}
                            </Badge>
                            {!p.isActive ? (
                              <Badge variant="warning">Inactive</Badge>
                            ) : null}
                            {p.isPreorder ? (
                              <Badge variant="secondary">Pre-Order</Badge>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Edit product"
                          onClick={() => openEditProduct(p)}
                        >
                          <Pencil className="size-3.5 text-muted-foreground" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Delete product"
                          onClick={() =>
                            void runAction(async () => {
                              await adminFetch(`/api/admin/catalog/products/${p.id}`, {
                                method: "DELETE",
                              });
                            }, "Product deleted.")
                          }
                        >
                          <Trash2 className="size-3.5 text-muted-foreground" />
                        </Button>
                      </div>
                    </div>

                    <div className="grid gap-1.5 pt-1">
                      {p.variants.map((v) => {
                        const draftVal = stockDrafts[v.id] ?? "";
                        return (
                          <div
                            key={v.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-secondary/60 px-3 py-1.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <code className="font-mono font-medium text-foreground">
                                {v.sku}
                              </code>
                              <span className="text-muted-foreground">
                                {Object.entries(v.optionValuesJson)
                                  .map(([k, val]) => `${k}: ${val}`)
                                  .join(" · ") || "Default"}
                              </span>
                              <span className="font-medium tabular-nums text-foreground">
                                ৳{v.price} (Cost ৳{v.costPrice})
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 tabular-nums text-muted-foreground">
                              <span>
                                Avail:{" "}
                                <strong className="text-foreground">
                                  {v.availableQty}
                                </strong>{" "}
                                · Res:{" "}
                                <strong className="text-foreground">
                                  {v.reservedQty}
                                </strong>
                              </span>

                              <Button
                                size="sm"
                                variant="outline"
                                className="h-6 px-1.5 text-[11px]"
                                disabled={v.availableQty <= 0}
                                title="Subtract 1 stock"
                                onClick={() =>
                                  void runAction(async () => {
                                    await adminFetch(
                                      "/api/admin/catalog/inventory/adjust",
                                      {
                                        method: "POST",
                                        body: JSON.stringify({
                                          variantId: v.id,
                                          mode: "delta",
                                          quantity: -1,
                                          note: "Quick -1 stock from admin",
                                        }),
                                      }
                                    );
                                  }, `Removed -1 stock from ${v.sku}.`)
                                }
                              >
                                <Minus className="size-3" />
                              </Button>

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
                                +5
                              </Button>

                              <form
                                className="inline-flex items-center gap-1"
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  const qty = Number.parseInt(draftVal, 10);
                                  if (Number.isNaN(qty) || qty < 0) return;
                                  void runAction(async () => {
                                    await adminFetch(
                                      "/api/admin/catalog/inventory/adjust",
                                      {
                                        method: "POST",
                                        body: JSON.stringify({
                                          variantId: v.id,
                                          mode: "set",
                                          quantity: qty,
                                          note: "Set exact stock from admin",
                                        }),
                                      }
                                    );
                                    setStockDrafts((prev) => {
                                      const copy = { ...prev };
                                      delete copy[v.id];
                                      return copy;
                                    });
                                  }, `Set ${v.sku} stock to ${qty}.`);
                                }}
                              >
                                <Input
                                  type="number"
                                  min={0}
                                  placeholder="Set"
                                  className="h-6 w-14 px-1.5 text-[11px]"
                                  value={draftVal}
                                  onChange={(e) =>
                                    setStockDrafts((prev) => ({
                                      ...prev,
                                      [v.id]: e.target.value,
                                    }))
                                  }
                                />
                                {draftVal !== "" ? (
                                  <Button
                                    type="submit"
                                    size="icon"
                                    variant="secondary"
                                    className="size-6"
                                    title="Apply exact stock"
                                  >
                                    <Check className="size-3" />
                                  </Button>
                                ) : null}
                              </form>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Edit Product Slide-Over Drawer */}
          <SlideOverDrawer
            open={Boolean(editingProduct)}
            onClose={() => setEditingProduct(null)}
            size="md"
            title={editingProduct ? `Edit: ${editingProduct.title}` : "Edit Product"}
            subtitle={editingProduct ? `/${editingProduct.slug}` : undefined}
          >
            {editingProduct ? (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await adminFetch(
                      `/api/admin/catalog/products/${editingProduct.id}`,
                      {
                        method: "PATCH",
                        body: JSON.stringify({
                          title: editProdForm.title,
                          categoryId: editProdForm.categoryId,
                          brandId: editProdForm.brandId || null,
                          basePrice: editProdForm.basePrice,
                          costPrice: editProdForm.costPrice || null,
                          descriptionHtml: editProdForm.descriptionHtml,
                          ogImageUrl: editProdForm.ogImageUrl || null,
                          isActive: editProdForm.isActive,
                          isPreorder: editProdForm.isPreorder,
                        }),
                      }
                    );
                    setEditingProduct(null);
                  }, "Product updated.");
                }}
              >
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Product Title
                  </label>
                  <Input
                    required
                    value={editProdForm.title}
                    onChange={(e) =>
                      setEditProdForm({ ...editProdForm, title: e.target.value })
                    }
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-foreground">
                      Category
                    </label>
                    <Select
                      required
                      value={editProdForm.categoryId}
                      onChange={(e) =>
                        setEditProdForm({
                          ...editProdForm,
                          categoryId: e.target.value,
                        })
                      }
                    >
                      {orderedCategories.map(({ cat, depth }) => (
                        <option key={cat.id} value={cat.id}>
                          {depth > 0 ? `${"— ".repeat(depth)}${cat.name}` : cat.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-foreground">
                      Brand
                    </label>
                    <Select
                      value={editProdForm.brandId}
                      onChange={(e) =>
                        setEditProdForm({
                          ...editProdForm,
                          brandId: e.target.value,
                        })
                      }
                    >
                      <option value="">No Brand</option>
                      {brands.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-foreground">
                      Base Price
                    </label>
                    <Input
                      required
                      value={editProdForm.basePrice}
                      onChange={(e) =>
                        setEditProdForm({
                          ...editProdForm,
                          basePrice: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-foreground">
                      Cost Price
                    </label>
                    <Input
                      value={editProdForm.costPrice}
                      onChange={(e) =>
                        setEditProdForm({
                          ...editProdForm,
                          costPrice: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Description
                  </label>
                  <Textarea
                    value={editProdForm.descriptionHtml}
                    onChange={(e) =>
                      setEditProdForm({
                        ...editProdForm,
                        descriptionHtml: e.target.value,
                      })
                    }
                  />
                </div>

                <ImageUploader
                  folder="products"
                  value={editProdForm.ogImageUrl}
                  onChange={(url) =>
                    setEditProdForm({ ...editProdForm, ogImageUrl: url })
                  }
                  label="Product Cover Image"
                />

                <div className="flex flex-wrap gap-5 pt-1 text-xs text-foreground">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={editProdForm.isActive}
                      onChange={(e) =>
                        setEditProdForm({
                          ...editProdForm,
                          isActive: e.target.checked,
                        })
                      }
                    />
                    Active (Visible on storefront)
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={editProdForm.isPreorder}
                      onChange={(e) =>
                        setEditProdForm({
                          ...editProdForm,
                          isPreorder: e.target.checked,
                        })
                      }
                    />
                    Allow Pre-Order
                  </label>
                </div>

                <div className="flex justify-end gap-2 border-t border-border pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEditingProduct(null)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" size="sm">
                    Save Changes
                  </Button>
                </div>
              </form>
            ) : null}
          </SlideOverDrawer>
        </div>
      ) : null}

      {/* ===================== CATEGORIES TAB ===================== */}
      {tab === "categories" ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>
                {editingCatId ? "Edit Category" : "Add Category"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    if (editingCatId) {
                      await adminFetch(
                        `/api/admin/catalog/categories/${editingCatId}`,
                        {
                          method: "PATCH",
                          body: JSON.stringify({
                            name: catForm.name,
                            parentId: catForm.parentId || null,
                            seoTitle: catForm.seoTitle || null,
                            isActive: catForm.isActive,
                          }),
                        }
                      );
                      cancelEditCategory();
                    } else {
                      await adminFetch("/api/admin/catalog/categories", {
                        method: "POST",
                        body: JSON.stringify({
                          name: catForm.name,
                          parentId: catForm.parentId || null,
                          seoTitle: catForm.seoTitle || null,
                          isActive: catForm.isActive,
                        }),
                      });
                      setCatForm({
                        name: "",
                        parentId: "",
                        seoTitle: "",
                        isActive: true,
                      });
                    }
                  }, editingCatId ? "Category updated." : "Category created.");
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
                  onChange={(e) =>
                    setCatForm({ ...catForm, parentId: e.target.value })
                  }
                >
                  <option value="">Top-Level Category</option>
                  {categories
                    .filter((c) => c.id !== editingCatId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        Parent: {c.name}
                      </option>
                    ))}
                </Select>
                <Input
                  placeholder="SEO Title (optional)"
                  value={catForm.seoTitle}
                  onChange={(e) =>
                    setCatForm({ ...catForm, seoTitle: e.target.value })
                  }
                />
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={catForm.isActive}
                    onChange={(e) =>
                      setCatForm({ ...catForm, isActive: e.target.checked })
                    }
                  />
                  Active
                </label>
                <div className="flex gap-2">
                  <Button type="submit" className="flex-1">
                    {editingCatId ? (
                      "Save Changes"
                    ) : (
                      <>
                        <Plus className="h-4 w-4" /> Create Category
                      </>
                    )}
                  </Button>
                  {editingCatId ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={cancelEditCategory}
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
              <CardTitle>Categories ({categories.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {orderedCategories.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  No categories yet. Add your first category on the left.
                </p>
              ) : (
                orderedCategories.map(({ cat, depth, parentName }) => {
                  const prodCount = productCountByCat.get(cat.id) ?? 0;
                  return (
                    <div
                      key={cat.id}
                      style={{ marginLeft: depth > 0 ? `${Math.min(depth, 3) * 20}px` : undefined }}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border bg-secondary/40 px-3 py-2 text-sm"
                    >
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        {depth > 0 ? (
                          <CornerDownRight className="size-3.5 shrink-0 text-muted-foreground" />
                        ) : null}
                        <span className="font-medium text-foreground">
                          {cat.name}
                        </span>
                        <span className="font-mono text-xs text-muted-foreground">
                          /{cat.slug}
                        </span>
                        {parentName ? (
                          <Badge variant="secondary">in {parentName}</Badge>
                        ) : null}
                        <Badge variant="secondary">
                          {prodCount} {prodCount === 1 ? "product" : "products"}
                        </Badge>
                        {!cat.isActive ? (
                          <Badge variant="warning">Inactive</Badge>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Edit category"
                          onClick={() => startEditCategory(cat)}
                        >
                          <Pencil className="size-3.5 text-muted-foreground" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Delete category"
                          onClick={() =>
                            void runAction(async () => {
                              await adminFetch(
                                `/api/admin/catalog/categories/${cat.id}`,
                                { method: "DELETE" }
                              );
                            }, "Category deleted.")
                          }
                        >
                          <Trash2 className="size-3.5 text-muted-foreground" />
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* ===================== BRANDS TAB ===================== */}
      {tab === "brands" ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>
                {editingBrandId ? "Edit Brand" : "Add Brand"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    if (editingBrandId) {
                      await adminFetch(
                        `/api/admin/catalog/brands/${editingBrandId}`,
                        {
                          method: "PATCH",
                          body: JSON.stringify({
                            name: brandForm.name,
                            logoUrl: brandForm.logoUrl || null,
                            isActive: brandForm.isActive,
                          }),
                        }
                      );
                      cancelEditBrand();
                    } else {
                      await adminFetch("/api/admin/catalog/brands", {
                        method: "POST",
                        body: JSON.stringify({
                          name: brandForm.name,
                          logoUrl: brandForm.logoUrl || null,
                          isActive: brandForm.isActive,
                        }),
                      });
                      setBrandForm({ name: "", logoUrl: "", isActive: true });
                    }
                  }, editingBrandId ? "Brand updated." : "Brand created.");
                }}
              >
                <Input
                  required
                  placeholder="Brand Name"
                  value={brandForm.name}
                  onChange={(e) =>
                    setBrandForm({ ...brandForm, name: e.target.value })
                  }
                />
                <ImageUploader
                  folder="brands"
                  value={brandForm.logoUrl}
                  onChange={(url) =>
                    setBrandForm({ ...brandForm, logoUrl: url })
                  }
                  label="Upload Brand Logo (WebP)"
                />
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={brandForm.isActive}
                    onChange={(e) =>
                      setBrandForm({ ...brandForm, isActive: e.target.checked })
                    }
                  />
                  Active
                </label>
                <div className="flex gap-2">
                  <Button type="submit" className="flex-1">
                    {editingBrandId ? (
                      "Save Changes"
                    ) : (
                      <>
                        <Plus className="h-4 w-4" /> Create Brand
                      </>
                    )}
                  </Button>
                  {editingBrandId ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={cancelEditBrand}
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
              <CardTitle>Brands ({brands.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {brands.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  No brands yet. Add your first brand on the left.
                </p>
              ) : (
                brands.map((b) => {
                  const prodCount = productCountByBrand.get(b.id) ?? 0;
                  return (
                    <div
                      key={b.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border bg-secondary/40 px-3 py-2 text-sm"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {b.logoUrl ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={b.logoUrl}
                            alt={b.name}
                            className="size-8 shrink-0 rounded-lg border border-border bg-white object-contain p-0.5"
                          />
                        ) : (
                          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-xs font-semibold text-muted-foreground">
                            {b.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-foreground">
                            {b.name}
                          </span>
                          <span className="font-mono text-xs text-muted-foreground">
                            /{b.slug}
                          </span>
                          <Badge variant="secondary">
                            {prodCount} {prodCount === 1 ? "product" : "products"}
                          </Badge>
                          {!b.isActive ? (
                            <Badge variant="warning">Inactive</Badge>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Edit brand"
                          onClick={() => startEditBrand(b)}
                        >
                          <Pencil className="size-3.5 text-muted-foreground" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Delete brand"
                          onClick={() =>
                            void runAction(async () => {
                              await adminFetch(`/api/admin/catalog/brands/${b.id}`, {
                                method: "DELETE",
                              });
                            }, "Brand deleted.")
                          }
                        >
                          <Trash2 className="size-3.5 text-muted-foreground" />
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* ===================== REVIEWS TAB ===================== */}
      {tab === "reviews" ? (
        <Card>
          <CardHeader>
            <CardTitle>Review Moderation Queue ({reviews.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {reviews.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No reviews submitted yet.
              </p>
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
                      <strong className="text-foreground">
                        {r.reviewerName}:
                      </strong>{" "}
                      {r.comment}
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

      {/* ===================== BULK IMPORT / EXPORT TAB ===================== */}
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
                <div className="space-y-1 rounded-xl border border-border bg-secondary/60 p-3 text-foreground">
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
