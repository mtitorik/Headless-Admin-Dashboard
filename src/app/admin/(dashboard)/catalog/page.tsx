"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Check,
  ChevronUp,
  ClipboardPaste,
  CornerDownRight,
  Download,
  Eye,
  Grid3x3,
  ImagePlus,
  Minus,
  Pencil,
  Plus,
  Search,
  Upload,
  X,
} from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FloatingInput, Input, Select, Textarea } from "@/components/ui/input";
import { AnimatedCollapse } from "@/components/admin/animated-collapse";
import { ConfirmDeleteButton } from "@/components/admin/confirm-delete-button";
import { ImageUploader } from "@/components/admin/image-uploader";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";
import { SlideOverDrawer } from "@/components/admin/slide-over-drawer";
import { useToast } from "@/components/admin/toast";

type Tab = "products" | "categories" | "brands" | "reviews" | "bulk";

interface Category {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  imageUrl?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  sortOrder?: number;
  isActive: boolean;
}

interface Brand {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  isActive: boolean;
}

interface CollectionOption {
  id: string;
  name: string;
  slug: string;
  badgeColor: string;
  isActive: boolean;
  productCount: number;
}

interface AdminVariant {
  id: string;
  sku: string;
  optionValuesJson: Record<string, string>;
  price: string;
  costPrice: string;
  imageUrl?: string | null;
  availableQty: number;
  reservedQty: number;
  lowStockThreshold?: number;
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
  collectionIds?: string[];
  collections?: Array<{ id: string; name: string; badgeColor: string }>;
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
  imageUrl: string | null;
}

const MAX_MATRIX_VARIANTS = 60;

function sanitizePreviewHtml(raw: string): string {
  return raw
    .replace(
      /<(script|iframe|object|embed|svg|math|style|link|meta|base|form)\b[^<]*(?:(?!<\/\1>)<[^<]*)*<\/\1>/gi,
      ""
    )
    .replace(/<(script|iframe|object|embed|svg|math|style|link|meta|base|form)\b[^>]*\/?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src|action|formaction|xlink:href)\s*=\s*("|\')?\s*(javascript|vbscript|data):/gi, "$1=$2#blocked:");
}

function parseBulkSpecs(raw: string): Array<{ specKey: string; specValue: string }> {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const parsed: Array<{ specKey: string; specValue: string }> = [];
  for (const line of lines) {
    let key = "";
    let val = "";
    if (line.includes("\t")) {
      const parts = line.split("\t");
      key = parts[0]?.trim() ?? "";
      val = parts.slice(1).join(" ").trim();
    } else if (line.includes(":")) {
      const idx = line.indexOf(":");
      key = line.slice(0, idx).trim();
      val = line.slice(idx + 1).trim();
    } else if (line.includes(" - ")) {
      const idx = line.indexOf(" - ");
      key = line.slice(0, idx).trim();
      val = line.slice(idx + 3).trim();
    }
    if (key && val) {
      parsed.push({ specKey: key.replace(/^[-•*]\s*/, ""), specValue: val });
    }
  }
  return parsed;
}

function buildMatrix(
  options: Array<{ name: string; rawValues: string }>,
  skuPrefix: string,
  sellingPrice: string,
  buyingPrice: string
): { drafts: VariantDraft[]; truncated: boolean } {
  const valid = options
    .map((o) => ({
      name: o.name.trim(),
      values: Array.from(
        new Set(
          o.rawValues
            .split(",")
            .map((v) => v.trim())
            .filter(Boolean)
        )
      ),
    }))
    .filter((o) => o.name && o.values.length > 0);

  if (valid.length === 0) return { drafts: [], truncated: false };

  let combos: Array<Record<string, string>> = [{}];
  let truncated = false;
  for (const opt of valid) {
    const next: Array<Record<string, string>> = [];
    for (const combo of combos) {
      for (const val of opt.values) {
        if (next.length >= MAX_MATRIX_VARIANTS) {
          truncated = true;
          break;
        }
        next.push({ ...combo, [opt.name]: val });
      }
      if (next.length >= MAX_MATRIX_VARIANTS) break;
    }
    combos = next;
  }

  const prefix =
    (skuPrefix || "SKU")
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 14) || "SKU";

  const drafts = combos.map((optionValues) => {
    const suffix = Object.values(optionValues)
      .map((v) => v.toUpperCase().replace(/[^A-Z0-9]+/g, "").slice(0, 6))
      .join("-");
    return {
      sku: `${prefix}-${suffix}`,
      optionValues,
      price: sellingPrice || "0.00",
      costPrice: buyingPrice || "0.00",
      weightGrams: 0,
      initialStock: 10,
      imageUrl: null,
    };
  });

  return { drafts, truncated };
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
  const toast = useToast();

  const urlTab = searchParams.get("tab");
  const urlQuery = searchParams.get("q") ?? "";
  const urlLowStock = searchParams.get("low_stock") === "1";
  const urlNew = searchParams.get("new") === "1";

  const [tab, setTab] = React.useState<Tab>(isValidTab(urlTab) ? urlTab : "products");

  React.useEffect(() => {
    if (isValidTab(urlTab)) setTab(urlTab);
  }, [urlTab]);

  const [productSearch, setProductSearch] = React.useState(urlQuery);
  const [lowStockOnly, setLowStockOnly] = React.useState(urlLowStock);
  const [showCreateProduct, setShowCreateProduct] = React.useState(urlNew);
  const productTitleInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (urlQuery) setProductSearch(urlQuery);
  }, [urlQuery]);
  React.useEffect(() => {
    if (urlLowStock) setLowStockOnly(true);
  }, [urlLowStock]);
  React.useEffect(() => {
    if (urlNew) setShowCreateProduct(true);
  }, [urlNew]);

  const [categoryFilter, setCategoryFilter] = React.useState("");
  const [brandFilter, setBrandFilter] = React.useState("");
  const [brandSearch, setBrandSearch] = React.useState("");
  const [loading, setLoading] = React.useState(true);

  const [categories, setCategories] = React.useState<Category[]>([]);
  const [brands, setBrands] = React.useState<Brand[]>([]);
  const [collections, setCollections] = React.useState<CollectionOption[]>([]);
  const [products, setProducts] = React.useState<AdminProduct[]>([]);
  const [reviews, setReviews] = React.useState<AdminReview[]>([]);
  const [reviewFilter, setReviewFilter] = React.useState<
    "pending" | "approved" | "rejected" | "all"
  >("pending");

  // Category create / edit form
  const [editingCatId, setEditingCatId] = React.useState<string | null>(null);
  const [catForm, setCatForm] = React.useState({
    name: "",
    parentId: "",
    imageUrl: "",
    seoTitle: "",
    seoDescription: "",
    sortOrder: "0",
    isActive: true,
  });

  // Brand create / edit form
  const [editingBrandId, setEditingBrandId] = React.useState<string | null>(null);
  const [brandForm, setBrandForm] = React.useState({
    name: "",
    logoUrl: "",
    isActive: true,
  });

  // Product create form (Selling Price & Buying Price start empty!)
  const [prodForm, setProdForm] = React.useState({
    title: "",
    categoryId: "",
    brandId: "",
    sellingPrice: "",
    buyingPrice: "",
    descriptionHtml: "",
    ogImageUrl: "",
    isPreorder: false,
    collectionIds: [] as string[],
  });
  const [descTab, setDescTab] = React.useState<"write" | "preview">("write");
  const [optionDrafts, setOptionDrafts] = React.useState<
    Array<{ name: string; rawValues: string }>
  >([
    { name: "Color", rawValues: "" },
    { name: "Size", rawValues: "" },
  ]);
  const [variantDrafts, setVariantDrafts] = React.useState<VariantDraft[]>([]);
  const [uploadingVariantIdx, setUploadingVariantIdx] = React.useState<number | null>(
    null
  );
  const [specDrafts, setSpecDrafts] = React.useState<
    Array<{ specKey: string; specValue: string }>
  >([]);
  const [showBulkSpecPaste, setShowBulkSpecPaste] = React.useState(false);
  const [bulkSpecText, setBulkSpecText] = React.useState("");

  // Product edit drawer
  const [editingProduct, setEditingProduct] = React.useState<AdminProduct | null>(null);
  const [editProdForm, setEditProdForm] = React.useState({
    title: "",
    categoryId: "",
    brandId: "",
    sellingPrice: "",
    buyingPrice: "",
    descriptionHtml: "",
    ogImageUrl: "",
    isActive: true,
    isPreorder: false,
    collectionIds: [] as string[],
  });

  // Inline exact stock & price editors per variant
  const [stockDrafts, setStockDrafts] = React.useState<Record<string, string>>({});
  const [editingPriceVariantId, setEditingPriceVariantId] = React.useState<string | null>(
    null
  );
  const [inlinePriceDraft, setInlinePriceDraft] = React.useState({
    price: "",
    costPrice: "",
  });

  // Bulk import state
  const [importResult, setImportResult] = React.useState<{
    totalRows: number;
    importedCount: number;
    updatedCount: number;
    errors: Array<{ row: number; message: string }>;
  } | null>(null);

  const loadAll = React.useCallback(async () => {
    try {
      const [c, b, cols, p, r] = await Promise.all([
        adminFetch<Category[]>("/api/admin/catalog/categories"),
        adminFetch<Brand[]>("/api/admin/catalog/brands"),
        adminFetch<CollectionOption[]>("/api/admin/catalog/collections"),
        adminFetch<AdminProduct[]>("/api/admin/catalog/products"),
        adminFetch<AdminReview[]>("/api/admin/catalog/reviews"),
      ]);
      setCategories(c);
      setBrands(b);
      setCollections(cols);
      setProducts(p);
      setReviews(r);
      if (c[0]) {
        setProdForm((prev) =>
          prev.categoryId ? prev : { ...prev, categoryId: c[0]!.id }
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load catalog");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  function handleTabChange(nextTab: Tab) {
    setTab(nextTab);
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", nextTab);
    if (nextTab !== "products") {
      params.delete("q");
      params.delete("low_stock");
      params.delete("new");
    }
    router.replace(`/admin/catalog?${params.toString()}`, { scroll: false });
  }

  async function runAction(fn: () => Promise<void>, successMessage?: string) {
    try {
      await fn();
      if (successMessage) toast.success(successMessage);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Operation failed");
    }
  }

  async function uploadVariantImage(idx: number, file: File) {
    setUploadingVariantIdx(idx);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "variants");
      const res = await adminFetch<{ url: string }>("/api/admin/media/upload", {
        method: "POST",
        body: fd,
      });
      setVariantDrafts((prev) =>
        prev.map((v, i) => (i === idx ? { ...v, imageUrl: res.url } : v))
      );
      toast.success("Variant image uploaded.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Image upload failed");
    } finally {
      setUploadingVariantIdx(null);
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

  // Hierarchical category ordering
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

    for (const r of roots) visit(r, 0, null);
    return result;
  }, [categories]);

  // Filtered products
  const filteredProducts = React.useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter && p.categoryId !== categoryFilter) return false;
      if (brandFilter && p.brandId !== brandFilter) return false;
      if (
        lowStockOnly &&
        !p.variants.some((v) => v.availableQty <= (v.lowStockThreshold ?? 5))
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.variants.some((v) => v.sku.toLowerCase().includes(q))
      );
    });
  }, [products, productSearch, categoryFilter, brandFilter, lowStockOnly]);

  const filteredBrands = React.useMemo(() => {
    const q = brandSearch.trim().toLowerCase();
    if (!q) return brands;
    return brands.filter(
      (b) => b.name.toLowerCase().includes(q) || b.slug.toLowerCase().includes(q)
    );
  }, [brands, brandSearch]);

  function openEditProduct(p: AdminProduct) {
    setEditingProduct(p);
    setEditProdForm({
      title: p.title,
      categoryId: p.categoryId,
      brandId: p.brandId ?? "",
      sellingPrice: p.basePrice,
      buyingPrice: p.costPrice ?? "",
      descriptionHtml: p.descriptionHtml ?? "",
      ogImageUrl: p.ogImageUrl ?? "",
      isActive: p.isActive,
      isPreorder: p.isPreorder,
      collectionIds: p.collectionIds ?? [],
    });
  }

  function startEditCategory(c: Category) {
    setEditingCatId(c.id);
    setCatForm({
      name: c.name,
      parentId: c.parentId ?? "",
      imageUrl: c.imageUrl ?? "",
      seoTitle: c.seoTitle ?? "",
      seoDescription: c.seoDescription ?? "",
      sortOrder: String(c.sortOrder ?? 0),
      isActive: c.isActive,
    });
  }

  function cancelEditCategory() {
    setEditingCatId(null);
    setCatForm({
      name: "",
      parentId: "",
      imageUrl: "",
      seoTitle: "",
      seoDescription: "",
      sortOrder: "0",
      isActive: true,
    });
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

  function toggleCollectionId(
    current: string[],
    id: string,
    setter: (next: string[]) => void
  ) {
    setter(
      current.includes(id)
        ? current.filter((x) => x !== id)
        : [...current, id]
    );
  }

  function jumpToProductsFiltered(opts: { categoryId?: string; brandId?: string }) {
    setCategoryFilter(opts.categoryId ?? "");
    setBrandFilter(opts.brandId ?? "");
    handleTabChange("products");
  }

  const autoMatrixPreview = React.useMemo(() => {
    if (variantDrafts.length > 0) {
      return { count: variantDrafts.length, truncated: false };
    }
    const { drafts, truncated } = buildMatrix(
      optionDrafts,
      prodForm.title || "PROD",
      prodForm.sellingPrice,
      prodForm.buyingPrice
    );
    return { count: drafts.length, truncated };
  }, [
    variantDrafts.length,
    optionDrafts,
    prodForm.title,
    prodForm.sellingPrice,
    prodForm.buyingPrice,
  ]);

  return (
    <div className="space-y-4">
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
              <ChevronUp
                className={`size-3.5 transition-transform duration-200 ${
                  showCreateProduct ? "rotate-0" : "rotate-180"
                }`}
              />
              {showCreateProduct ? "Hide New Product Form" : "New Product"}
            </Button>
          ) : null}
        </div>
      ) : null}

      {/* ===================== PRODUCTS & VARIANTS TAB ===================== */}
      {tab === "products" ? (
        <div className="space-y-4">
          <AnimatedCollapse
            open={showCreateProduct}
            onEntered={() => productTitleInputRef.current?.focus()}
          >
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>New Product</CardTitle>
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
                  className="space-y-5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runAction(async () => {
                      const cleanOptions = optionDrafts
                        .map((o, idx) => ({
                          name: o.name.trim(),
                          values: Array.from(
                            new Set(
                              o.rawValues
                                .split(",")
                                .map((v) => v.trim())
                                .filter(Boolean)
                            )
                          ),
                          sortOrder: idx,
                        }))
                        .filter((o) => o.name && o.values.length > 0);

                      const effectiveVariants =
                        variantDrafts.length > 0
                          ? variantDrafts
                          : cleanOptions.length > 0
                            ? buildMatrix(
                                optionDrafts,
                                prodForm.title || "PROD",
                                prodForm.sellingPrice,
                                prodForm.buyingPrice
                              ).drafts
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
                          basePrice: prodForm.sellingPrice,
                          costPrice: prodForm.buyingPrice || null,
                          descriptionHtml: prodForm.descriptionHtml,
                          ogImageUrl: prodForm.ogImageUrl || null,
                          isPreorder: prodForm.isPreorder,
                          options: cleanOptions,
                          variants: effectiveVariants,
                          specs: cleanSpecs,
                          collectionIds: prodForm.collectionIds,
                        }),
                      });

                      setProdForm((prev) => ({
                        ...prev,
                        title: "",
                        sellingPrice: "",
                        buyingPrice: "",
                        descriptionHtml: "",
                        ogImageUrl: "",
                        collectionIds: [],
                      }));
                      setVariantDrafts([]);
                      setSpecDrafts([]);
                      setShowCreateProduct(false);
                    }, "Product created and stock initialized.");
                  }}
                >
                  {/* Core Fields with Floating Labels */}
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <FloatingInput
                      ref={productTitleInputRef}
                      required
                      label="Product Title *"
                      value={prodForm.title}
                      onChange={(e) =>
                        setProdForm({ ...prodForm, title: e.target.value })
                      }
                    />
                    <Select
                      required
                      className="h-10"
                      value={prodForm.categoryId}
                      onChange={(e) =>
                        setProdForm({ ...prodForm, categoryId: e.target.value })
                      }
                    >
                      <option value="">Select Category *</option>
                      {orderedCategories.map(({ cat, depth }) => (
                        <option key={cat.id} value={cat.id}>
                          {depth > 0
                            ? `${"— ".repeat(depth)}${cat.name}`
                            : cat.name}
                        </option>
                      ))}
                    </Select>
                    <Select
                      className="h-10"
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
                      <FloatingInput
                        required
                        type="number"
                        step="0.01"
                        min="0"
                        label="Selling Price *"
                        value={prodForm.sellingPrice}
                        onChange={(e) =>
                          setProdForm({
                            ...prodForm,
                            sellingPrice: e.target.value,
                          })
                        }
                      />
                      <FloatingInput
                        type="number"
                        step="0.01"
                        min="0"
                        label="Buying Price"
                        value={prodForm.buyingPrice}
                        onChange={(e) =>
                          setProdForm({
                            ...prodForm,
                            buyingPrice: e.target.value,
                          })
                        }
                      />
                    </div>
                  </div>

                  {/* Dynamic Collections / Merchandising Badges */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground">
                        Collections &amp; Storefront Sections
                      </span>
                      <Link
                        href="/admin/collections"
                        className="text-[11px] font-medium text-muted-foreground hover:text-foreground hover:underline"
                      >
                        + Manage Collections
                      </Link>
                    </div>
                    {collections.filter((c) => c.isActive).length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No active collections yet. Create one in Collections to tag products (e.g. New Arrival, Featured).
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {collections
                          .filter((c) => c.isActive)
                          .map((col) => {
                            const selected = prodForm.collectionIds.includes(col.id);
                            return (
                              <button
                                key={col.id}
                                type="button"
                                onClick={() =>
                                  toggleCollectionId(
                                    prodForm.collectionIds,
                                    col.id,
                                    (next) =>
                                      setProdForm({
                                        ...prodForm,
                                        collectionIds: next,
                                      })
                                  )
                                }
                                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                                  selected
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-border bg-secondary/40 text-muted-foreground hover:bg-secondary hover:text-foreground"
                                }`}
                              >
                                {selected ? <Check className="size-3" /> : null}
                                {col.name}
                              </button>
                            );
                          })}
                      </div>
                    )}
                  </div>

                  {/* HTML Description with Live Preview Window */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground">
                        Product Description (HTML Supported)
                      </span>
                      <div className="inline-flex rounded-lg border border-border bg-secondary/60 p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setDescTab("write")}
                          className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors ${
                            descTab === "write"
                              ? "bg-card text-foreground shadow-2xs"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          Write HTML
                        </button>
                        <button
                          type="button"
                          onClick={() => setDescTab("preview")}
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
                            descTab === "preview"
                              ? "bg-card text-foreground shadow-2xs"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <Eye className="size-3" /> Live Preview
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-3 lg:grid-cols-2">
                      <Textarea
                        className={`min-h-[120px] font-mono text-xs ${
                          descTab === "preview" ? "hidden lg:block" : ""
                        }`}
                        placeholder="Paste HTML or plain text (e.g. <h3>Highlights</h3><ul><li>100% Cotton</li></ul>)"
                        value={prodForm.descriptionHtml}
                        onChange={(e) =>
                          setProdForm({
                            ...prodForm,
                            descriptionHtml: e.target.value,
                          })
                        }
                      />
                      <div
                        className={`min-h-[120px] rounded-xl border border-border bg-secondary/25 p-3.5 text-sm text-foreground ${
                          descTab === "write" ? "hidden lg:block" : ""
                        }`}
                      >
                        <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Live Rendered Preview
                        </p>
                        {prodForm.descriptionHtml.trim() ? (
                          <div
                            className="prose prose-sm max-w-none dark:prose-invert [&_h3]:text-sm [&_h3]:font-semibold [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
                            dangerouslySetInnerHTML={{
                              __html: sanitizePreviewHtml(prodForm.descriptionHtml),
                            }}
                          />
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            Formatted description preview will appear here as you type or paste HTML.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <ImageUploader
                    folder="products"
                    value={prodForm.ogImageUrl}
                    onChange={(url) =>
                      setProdForm({ ...prodForm, ogImageUrl: url })
                    }
                    label="Product Cover Image (Auto WebP)"
                  />

                  {/* Multi-Option (>2) & Per-Variant Image Matrix */}
                  <div className="space-y-3 rounded-xl border border-border bg-secondary/30 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-semibold text-foreground">
                          Options &amp; Variant Matrix (Supports 3+ Options &amp; Per-Variant Photos)
                        </p>
                        {autoMatrixPreview.count > 0 ? (
                          <Badge variant="secondary">
                            {autoMatrixPreview.count} variant(s)
                            {autoMatrixPreview.truncated
                              ? ` (capped at ${MAX_MATRIX_VARIANTS})`
                              : ""}
                          </Badge>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setOptionDrafts([
                              ...optionDrafts,
                              { name: "", rawValues: "" },
                            ])
                          }
                        >
                          <Plus className="h-3.5 w-3.5" /> Add Option
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            const res = buildMatrix(
                              optionDrafts,
                              prodForm.title || "PROD",
                              prodForm.sellingPrice,
                              prodForm.buyingPrice
                            );
                            setVariantDrafts(res.drafts);
                            if (res.truncated) {
                              toast.info(
                                `Matrix capped at ${MAX_MATRIX_VARIANTS} variants for performance.`
                              );
                            }
                          }}
                        >
                          <Grid3x3 className="h-3.5 w-3.5" /> Generate Matrix
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setVariantDrafts((prev) => [
                              ...prev,
                              {
                                sku: `${(prodForm.title || "SKU")
                                  .toUpperCase()
                                  .replace(/[^A-Z0-9]+/g, "-")
                                  .slice(0, 12)}-V${prev.length + 1}`,
                                optionValues: {
                                  Variant: `Option ${prev.length + 1}`,
                                },
                                price: prodForm.sellingPrice || "0.00",
                                costPrice: prodForm.buyingPrice || "0.00",
                                weightGrams: 0,
                                initialStock: 10,
                                imageUrl: null,
                              },
                            ])
                          }
                        >
                          <Plus className="h-3.5 w-3.5" /> Add Custom Variant
                        </Button>
                      </div>
                    </div>

                    {optionDrafts.map((opt, idx) => {
                      const chips = opt.rawValues
                        .split(",")
                        .map((v) => v.trim())
                        .filter(Boolean);
                      return (
                        <div key={idx} className="space-y-1.5">
                          <div className="flex items-center gap-2">
                            <Input
                              className="w-1/3"
                              placeholder="Option Name (e.g. Color, Size, Material)"
                              value={opt.name}
                              onChange={(e) => {
                                const next = [...optionDrafts];
                                next[idx] = { ...opt, name: e.target.value };
                                setOptionDrafts(next);
                              }}
                            />
                            <Input
                              className="flex-1"
                              placeholder="Comma-separated values (e.g. Black, Silver, Navy)"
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
                                setOptionDrafts(
                                  optionDrafts.filter((_, i) => i !== idx)
                                )
                              }
                            >
                              <X className="size-3.5 text-muted-foreground" />
                            </Button>
                          </div>
                          {chips.length > 0 ? (
                            <div className="flex flex-wrap gap-1 pl-1">
                              {chips.map((c) => (
                                <span
                                  key={c}
                                  className="rounded-md bg-secondary px-2 py-0.5 text-[10.5px] text-muted-foreground"
                                >
                                  {c}
                                </span>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}

                    {variantDrafts.length > 0 ? (
                      <div className="overflow-x-auto rounded-xl border border-border bg-card">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-border bg-secondary/60 text-muted-foreground">
                            <tr>
                              <th className="w-14 px-3 py-2">Photo</th>
                              <th className="px-3 py-2">Variant</th>
                              <th className="px-3 py-2">SKU</th>
                              <th className="px-3 py-2">Selling</th>
                              <th className="px-3 py-2">Buying</th>
                              <th className="px-3 py-2">Stock</th>
                              <th className="w-10 px-2 py-2" />
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/70">
                            {variantDrafts.map((v, idx) => (
                              <tr key={idx}>
                                <td className="px-3 py-1.5">
                                  <label
                                    title="Upload variant image"
                                    className="relative flex size-9 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-border bg-secondary/40 hover:bg-secondary"
                                  >
                                    {v.imageUrl ? (
                                      /* eslint-disable-next-line @next/next/no-img-element */
                                      <img
                                        src={v.imageUrl}
                                        alt={v.sku}
                                        className="size-full object-cover"
                                      />
                                    ) : (
                                      <ImagePlus className="size-4 text-muted-foreground" />
                                    )}
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="hidden"
                                      disabled={uploadingVariantIdx === idx}
                                      onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (f) void uploadVariantImage(idx, f);
                                      }}
                                    />
                                  </label>
                                </td>
                                <td className="px-3 py-1.5 font-medium">
                                  {Object.entries(v.optionValues)
                                    .map(([k, val]) => `${k}: ${val}`)
                                    .join(" / ") || "Custom"}
                                </td>
                                <td className="px-3 py-1.5">
                                  <Input
                                    className="h-7 font-mono text-xs"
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
                                      next[idx] = {
                                        ...v,
                                        costPrice: e.target.value,
                                      };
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

                  {/* Custom Specifications + Bulk List Paste */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground">
                        Specifications (e.g. Warranty, Material, Dimensions)
                      </span>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setShowBulkSpecPaste((prev) => !prev)
                          }
                        >
                          <ClipboardPaste className="h-3.5 w-3.5" /> Paste Bulk List
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setSpecDrafts([
                              ...specDrafts,
                              { specKey: "", specValue: "" },
                            ])
                          }
                        >
                          <Plus className="h-3.5 w-3.5" /> Add Spec
                        </Button>
                      </div>
                    </div>

                    {showBulkSpecPaste ? (
                      <div className="space-y-2 rounded-xl border border-border bg-secondary/30 p-3">
                        <Textarea
                          className="min-h-[84px] font-mono text-xs"
                          placeholder={`Paste one spec per line (Key: Value, Key - Value, or Tab-separated):\nMaterial: 100% Organic Cotton\nWeight: 220 GSM\nWarranty: 6 Months`}
                          value={bulkSpecText}
                          onChange={(e) => setBulkSpecText(e.target.value)}
                        />
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setShowBulkSpecPaste(false);
                              setBulkSpecText("");
                            }}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              const parsed = parseBulkSpecs(bulkSpecText);
                              if (parsed.length === 0) {
                                toast.error(
                                  "Could not parse specs. Use 'Key: Value' per line."
                                );
                                return;
                              }
                              setSpecDrafts((prev) => [...prev, ...parsed]);
                              setBulkSpecText("");
                              setShowBulkSpecPaste(false);
                              toast.success(`Added ${parsed.length} specification(s).`);
                            }}
                          >
                            Parse &amp; Add Specs
                          </Button>
                        </div>
                      </div>
                    ) : null}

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
                            setSpecDrafts(
                              specDrafts.filter((_, i) => i !== idx)
                            )
                          }
                        >
                          <X className="size-3.5 text-muted-foreground" />
                        </Button>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                    <label className="flex items-center gap-2 text-xs text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={prodForm.isPreorder}
                        onChange={(e) =>
                          setProdForm({
                            ...prodForm,
                            isPreorder: e.target.checked,
                          })
                        }
                      />
                      Allow Pre-Order (sellable when stock = 0)
                    </label>
                    <Button
                      type="submit"
                      disabled={!prodForm.categoryId || !prodForm.sellingPrice}
                    >
                      <Plus className="h-4 w-4" /> Create Product
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </AnimatedCollapse>

          {/* Filter & Search Bar */}
          <div className="flex flex-wrap items-center gap-2">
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
            <button
              type="button"
              onClick={() => setLowStockOnly((prev) => !prev)}
              className={`h-9 cursor-pointer rounded-xl border px-3 text-xs font-medium transition-colors ${
                lowStockOnly
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground"
              }`}
            >
              Low Stock Only
            </button>
            {productSearch || categoryFilter || brandFilter || lowStockOnly ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setProductSearch("");
                  setCategoryFilter("");
                  setBrandFilter("");
                  setLowStockOnly(false);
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
              {loading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="h-24 animate-pulse rounded-xl bg-secondary/50"
                    />
                  ))}
                </div>
              ) : filteredProducts.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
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
                            {p.collections?.map((col) => (
                              <Badge key={col.id} variant="secondary">
                                {col.name}
                              </Badge>
                            ))}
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
                        <ConfirmDeleteButton
                          title="Delete product"
                          onConfirm={() =>
                            void runAction(async () => {
                              await adminFetch(
                                `/api/admin/catalog/products/${p.id}`,
                                { method: "DELETE" }
                              );
                            }, "Product deleted.")
                          }
                        />
                      </div>
                    </div>

                    <div className="grid gap-1.5 pt-1">
                      {p.variants.map((v) => {
                        const draftVal = stockDrafts[v.id] ?? "";
                        const isEditingPrice = editingPriceVariantId === v.id;
                        return (
                          <div
                            key={v.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-secondary/60 px-3 py-1.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              {v.imageUrl ? (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={v.imageUrl}
                                  alt={v.sku}
                                  className="size-6 rounded border border-border object-cover"
                                />
                              ) : null}
                              <code className="font-mono font-medium text-foreground">
                                {v.sku}
                              </code>
                              <span className="text-muted-foreground">
                                {Object.entries(v.optionValuesJson)
                                  .map(([k, val]) => `${k}: ${val}`)
                                  .join(" · ") || "Default"}
                              </span>

                              {isEditingPrice ? (
                                <form
                                  className="inline-flex items-center gap-1"
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    void runAction(async () => {
                                      await adminFetch(
                                        `/api/admin/catalog/variants/${v.id}`,
                                        {
                                          method: "PATCH",
                                          body: JSON.stringify({
                                            price: inlinePriceDraft.price,
                                            costPrice: inlinePriceDraft.costPrice,
                                          }),
                                        }
                                      );
                                      setEditingPriceVariantId(null);
                                    }, `Updated pricing for ${v.sku}.`);
                                  }}
                                >
                                  <Input
                                    className="h-6 w-20 px-1.5 text-[11px]"
                                    placeholder="Sell"
                                    value={inlinePriceDraft.price}
                                    onChange={(e) =>
                                      setInlinePriceDraft({
                                        ...inlinePriceDraft,
                                        price: e.target.value,
                                      })
                                    }
                                  />
                                  <Input
                                    className="h-6 w-20 px-1.5 text-[11px]"
                                    placeholder="Buy"
                                    value={inlinePriceDraft.costPrice}
                                    onChange={(e) =>
                                      setInlinePriceDraft({
                                        ...inlinePriceDraft,
                                        costPrice: e.target.value,
                                      })
                                    }
                                  />
                                  <Button
                                    type="submit"
                                    size="icon"
                                    variant="secondary"
                                    className="size-6"
                                  >
                                    <Check className="size-3" />
                                  </Button>
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    className="size-6"
                                    onClick={() => setEditingPriceVariantId(null)}
                                  >
                                    <X className="size-3" />
                                  </Button>
                                </form>
                              ) : (
                                <button
                                  type="button"
                                  title="Click to edit selling/buying price"
                                  onClick={() => {
                                    setEditingPriceVariantId(v.id);
                                    setInlinePriceDraft({
                                      price: v.price,
                                      costPrice: v.costPrice,
                                    });
                                  }}
                                  className="cursor-pointer rounded px-1.5 py-0.5 font-medium tabular-nums text-foreground transition-colors hover:bg-card"
                                >
                                  Sell ৳{v.price}{" "}
                                  <span className="text-muted-foreground">
                                    (Buy ৳{v.costPrice})
                                  </span>
                                </button>
                              )}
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
                          basePrice: editProdForm.sellingPrice,
                          costPrice: editProdForm.buyingPrice || null,
                          descriptionHtml: editProdForm.descriptionHtml,
                          ogImageUrl: editProdForm.ogImageUrl || null,
                          isActive: editProdForm.isActive,
                          isPreorder: editProdForm.isPreorder,
                          collectionIds: editProdForm.collectionIds,
                        }),
                      }
                    );
                    setEditingProduct(null);
                  }, "Product updated.");
                }}
              >
                <FloatingInput
                  required
                  label="Product Title *"
                  value={editProdForm.title}
                  onChange={(e) =>
                    setEditProdForm({ ...editProdForm, title: e.target.value })
                  }
                />

                <div className="grid gap-3 sm:grid-cols-2">
                  <Select
                    required
                    className="h-10"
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
                  <Select
                    className="h-10"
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

                <div className="grid gap-3 sm:grid-cols-2">
                  <FloatingInput
                    required
                    type="number"
                    step="0.01"
                    min="0"
                    label="Selling Price *"
                    value={editProdForm.sellingPrice}
                    onChange={(e) =>
                      setEditProdForm({
                        ...editProdForm,
                        sellingPrice: e.target.value,
                      })
                    }
                  />
                  <FloatingInput
                    type="number"
                    step="0.01"
                    min="0"
                    label="Buying Price"
                    value={editProdForm.buyingPrice}
                    onChange={(e) =>
                      setEditProdForm({
                        ...editProdForm,
                        buyingPrice: e.target.value,
                      })
                    }
                  />
                </div>

                {collections.length > 0 ? (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-foreground">
                      Collections
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {collections.map((col) => {
                        const selected = editProdForm.collectionIds.includes(
                          col.id
                        );
                        return (
                          <button
                            key={col.id}
                            type="button"
                            onClick={() =>
                              toggleCollectionId(
                                editProdForm.collectionIds,
                                col.id,
                                (next) =>
                                  setEditProdForm({
                                    ...editProdForm,
                                    collectionIds: next,
                                  })
                              )
                            }
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                              selected
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-secondary/40 text-muted-foreground hover:bg-secondary"
                            }`}
                          >
                            {selected ? <Check className="size-3" /> : null}
                            {col.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Description (HTML)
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
                    const payload = {
                      name: catForm.name,
                      parentId: catForm.parentId || null,
                      imageUrl: catForm.imageUrl || null,
                      seoTitle: catForm.seoTitle || null,
                      seoDescription: catForm.seoDescription || null,
                      sortOrder: Number.parseInt(catForm.sortOrder, 10) || 0,
                      isActive: catForm.isActive,
                    };
                    if (editingCatId) {
                      await adminFetch(
                        `/api/admin/catalog/categories/${editingCatId}`,
                        { method: "PATCH", body: JSON.stringify(payload) }
                      );
                      cancelEditCategory();
                    } else {
                      await adminFetch("/api/admin/catalog/categories", {
                        method: "POST",
                        body: JSON.stringify(payload),
                      });
                      cancelEditCategory();
                    }
                  }, editingCatId ? "Category updated." : "Category created.");
                }}
              >
                <FloatingInput
                  required
                  label="Category Name *"
                  value={catForm.name}
                  onChange={(e) =>
                    setCatForm({ ...catForm, name: e.target.value })
                  }
                />
                <Select
                  className="h-10"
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
                <div className="grid grid-cols-2 gap-2">
                  <FloatingInput
                    type="number"
                    label="Sort Order"
                    value={catForm.sortOrder}
                    onChange={(e) =>
                      setCatForm({ ...catForm, sortOrder: e.target.value })
                    }
                  />
                  <FloatingInput
                    label="SEO Title"
                    value={catForm.seoTitle}
                    onChange={(e) =>
                      setCatForm({ ...catForm, seoTitle: e.target.value })
                    }
                  />
                </div>
                <Textarea
                  className="min-h-[68px]"
                  placeholder="SEO Description (optional)"
                  value={catForm.seoDescription}
                  onChange={(e) =>
                    setCatForm({ ...catForm, seoDescription: e.target.value })
                  }
                />
                <ImageUploader
                  folder="categories"
                  value={catForm.imageUrl}
                  onChange={(url) => setCatForm({ ...catForm, imageUrl: url })}
                  label="Category Cover Image (WebP)"
                />
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={catForm.isActive}
                    onChange={(e) =>
                      setCatForm({ ...catForm, isActive: e.target.checked })
                    }
                  />
                  Active on Storefront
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
              <CardTitle>Category Tree ({categories.length})</CardTitle>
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
                      style={{
                        marginLeft:
                          depth > 0 ? `${Math.min(depth, 3) * 20}px` : undefined,
                      }}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border bg-secondary/40 px-3 py-2 text-sm"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {depth > 0 ? (
                          <CornerDownRight className="size-3.5 shrink-0 text-muted-foreground" />
                        ) : null}
                        {cat.imageUrl ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={cat.imageUrl}
                            alt={cat.name}
                            className="size-8 shrink-0 rounded-lg border border-border object-cover"
                          />
                        ) : null}
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-foreground">
                            {cat.name}
                          </span>
                          <span className="font-mono text-xs text-muted-foreground">
                            /{cat.slug}
                          </span>
                          {parentName ? (
                            <Badge variant="secondary">in {parentName}</Badge>
                          ) : null}
                          <button
                            type="button"
                            onClick={() =>
                              jumpToProductsFiltered({ categoryId: cat.id })
                            }
                            className="cursor-pointer rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-foreground hover:bg-accent"
                          >
                            {prodCount} {prodCount === 1 ? "product" : "products"}
                          </button>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(async () => {
                              await adminFetch(
                                `/api/admin/catalog/categories/${cat.id}`,
                                {
                                  method: "PATCH",
                                  body: JSON.stringify({
                                    isActive: !cat.isActive,
                                  }),
                                }
                              );
                            }, `${cat.name} marked ${cat.isActive ? "inactive" : "active"}.`)
                          }
                          className={`cursor-pointer rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                            cat.isActive
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-secondary text-muted-foreground"
                          }`}
                        >
                          {cat.isActive ? "Active" : "Inactive"}
                        </button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Edit category"
                          onClick={() => startEditCategory(cat)}
                        >
                          <Pencil className="size-3.5 text-muted-foreground" />
                        </Button>
                        <ConfirmDeleteButton
                          title="Delete category"
                          onConfirm={() =>
                            void runAction(async () => {
                              await adminFetch(
                                `/api/admin/catalog/categories/${cat.id}`,
                                { method: "DELETE" }
                              );
                            }, "Category deleted.")
                          }
                        />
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
                    const payload = {
                      name: brandForm.name,
                      logoUrl: brandForm.logoUrl || null,
                      isActive: brandForm.isActive,
                    };
                    if (editingBrandId) {
                      await adminFetch(
                        `/api/admin/catalog/brands/${editingBrandId}`,
                        { method: "PATCH", body: JSON.stringify(payload) }
                      );
                      cancelEditBrand();
                    } else {
                      await adminFetch("/api/admin/catalog/brands", {
                        method: "POST",
                        body: JSON.stringify(payload),
                      });
                      cancelEditBrand();
                    }
                  }, editingBrandId ? "Brand updated." : "Brand created.");
                }}
              >
                <FloatingInput
                  required
                  label="Brand Name *"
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
                  label="Brand Logo (WebP)"
                />
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={brandForm.isActive}
                    onChange={(e) =>
                      setBrandForm({ ...brandForm, isActive: e.target.checked })
                    }
                  />
                  Active on Storefront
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
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <CardTitle>Brands ({filteredBrands.length})</CardTitle>
              <div className="relative w-52">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-muted-foreground" />
                <Input
                  className="h-8 pl-8 text-xs"
                  placeholder="Search brands..."
                  value={brandSearch}
                  onChange={(e) => setBrandSearch(e.target.value)}
                />
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              {filteredBrands.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  {brands.length === 0
                    ? "No brands yet. Add your first brand on the left."
                    : "No brands match your search."}
                </p>
              ) : (
                filteredBrands.map((b) => {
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
                          <button
                            type="button"
                            onClick={() =>
                              jumpToProductsFiltered({ brandId: b.id })
                            }
                            className="cursor-pointer rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-foreground hover:bg-accent"
                          >
                            {prodCount} {prodCount === 1 ? "product" : "products"}
                          </button>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(async () => {
                              await adminFetch(
                                `/api/admin/catalog/brands/${b.id}`,
                                {
                                  method: "PATCH",
                                  body: JSON.stringify({
                                    isActive: !b.isActive,
                                  }),
                                }
                              );
                            }, `${b.name} marked ${b.isActive ? "inactive" : "active"}.`)
                          }
                          className={`cursor-pointer rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                            b.isActive
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-secondary text-muted-foreground"
                          }`}
                        >
                          {b.isActive ? "Active" : "Inactive"}
                        </button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Edit brand"
                          onClick={() => startEditBrand(b)}
                        >
                          <Pencil className="size-3.5 text-muted-foreground" />
                        </Button>
                        <ConfirmDeleteButton
                          title="Delete brand"
                          onConfirm={() =>
                            void runAction(async () => {
                              await adminFetch(
                                `/api/admin/catalog/brands/${b.id}`,
                                { method: "DELETE" }
                              );
                            }, "Brand deleted.")
                          }
                        />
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
      {tab === "reviews" ? (() => {
        const pendingCount = reviews.filter((r) => r.status === "pending").length;
        const visibleReviews =
          reviewFilter === "all"
            ? reviews
            : reviews.filter((r) => r.status === reviewFilter);

        return (
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle>
              Review Moderation Queue ({visibleReviews.length})
            </CardTitle>
            <SegmentedTabs
              layoutId="catalog-reviews-filter"
              value={reviewFilter}
              onChange={setReviewFilter}
              items={[
                { value: "pending", label: "Pending", count: pendingCount },
                { value: "approved", label: "Approved" },
                { value: "rejected", label: "Rejected" },
                { value: "all", label: "All" },
              ]}
            />
          </CardHeader>
          <CardContent className="space-y-2">
            {visibleReviews.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                {reviewFilter === "pending"
                  ? "No pending reviews to moderate."
                  : "No reviews match this filter."}
              </p>
            ) : (
              visibleReviews.map((r) => (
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
                    {r.status !== "approved" ? (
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
                    ) : null}
                    {r.status !== "rejected" ? (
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
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
        );
      })() : null}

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
                Download all products, variants, SKUs, selling/buying prices, and warehouse stock levels.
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
