"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { ImageUploader } from "@/components/admin/image-uploader";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";

type Tab = "menus" | "slides" | "banners" | "pages" | "redirects";

interface NavMenu {
  id: string;
  location: "header" | "footer";
  label: string;
  urlOrPath: string;
  sortOrder: number;
  isActive: boolean;
}

interface HeroSlide {
  id: string;
  title: string;
  subtitle: string | null;
  desktopImageUrl: string;
  mobileImageUrl: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  sortOrder: number;
  isActive: boolean;
}

interface Banner {
  id: string;
  slotKey: string;
  title: string;
  imageUrl: string;
  targetUrl: string | null;
  isActive: boolean;
}

interface StaticPage {
  id: string;
  slug: string;
  title: string;
  contentHtml: string;
  seoTitle: string | null;
  seoDescription: string | null;
  isPublished: boolean;
}

interface SlugRedirect {
  id: string;
  entityType: "product" | "category" | "page";
  oldSlug: string;
  newSlug: string;
  httpStatus: number;
}

export default function AdminCmsPage() {
  const [tab, setTab] = React.useState<Tab>("menus");
  const [error, setError] = React.useState<string | null>(null);
  const [menus, setMenus] = React.useState<NavMenu[]>([]);
  const [slides, setSlides] = React.useState<HeroSlide[]>([]);
  const [banners, setBanners] = React.useState<Banner[]>([]);
  const [pages, setPages] = React.useState<StaticPage[]>([]);
  const [redirects, setRedirects] = React.useState<SlugRedirect[]>([]);

  // Form states
  const [menuForm, setMenuForm] = React.useState({
    location: "header" as "header" | "footer",
    label: "",
    urlOrPath: "/",
    sortOrder: 0,
  });
  const [slideForm, setSlideForm] = React.useState({
    title: "",
    subtitle: "",
    desktopImageUrl: "",
    ctaLabel: "",
    ctaUrl: "",
    sortOrder: 0,
  });
  const [bannerForm, setBannerForm] = React.useState({
    slotKey: "home_top_banner",
    title: "",
    imageUrl: "",
    targetUrl: "",
  });
  const [pageForm, setPageForm] = React.useState({
    title: "",
    slug: "",
    contentHtml: "",
    seoTitle: "",
    isPublished: true,
  });
  const [redirectForm, setRedirectForm] = React.useState({
    entityType: "page" as "product" | "category" | "page",
    oldSlug: "",
    newSlug: "",
    httpStatus: 301,
  });

  const loadAll = React.useCallback(async () => {
    setError(null);
    try {
      const [m, s, b, p, r] = await Promise.all([
        adminFetch<NavMenu[]>("/api/admin/cms/menus"),
        adminFetch<HeroSlide[]>("/api/admin/cms/hero-slides"),
        adminFetch<Banner[]>("/api/admin/cms/banners"),
        adminFetch<StaticPage[]>("/api/admin/cms/pages"),
        adminFetch<SlugRedirect[]>("/api/admin/cms/redirects"),
      ]);
      setMenus(m);
      setSlides(s);
      setBanners(b);
      setPages(p);
      setRedirects(r);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load CMS data");
    }
  }, []);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function runAction(fn: () => Promise<void>) {
    setError(null);
    try {
      await fn();
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operation failed");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-foreground">Typed CMS</h1>
        <p className="text-[13.5px] text-muted-foreground">
          Manage storefront navigation menus, scheduled hero slides, slot banners, static pages, and 301 SEO redirects.
        </p>
      </div>

      <SegmentedTabs
        layoutId="cms-tabs"
        value={tab}
        onChange={setTab}
        items={[
          { value: "menus", label: "Menus", count: menus.length },
          { value: "slides", label: "Hero Slides", count: slides.length },
          { value: "banners", label: "Banners", count: banners.length },
          { value: "pages", label: "Static Pages", count: pages.length },
          { value: "redirects", label: "301 Redirects", count: redirects.length },
        ]}
      />

      {error ? (
        <div className="rounded-2xl border border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
          {error}
        </div>
      ) : null}

      {tab === "menus" ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Add Navigation Menu</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await adminFetch("/api/admin/cms/menus", {
                      method: "POST",
                      body: JSON.stringify(menuForm),
                    });
                    setMenuForm({ location: "header", label: "", urlOrPath: "/", sortOrder: 0 });
                  });
                }}
              >
                <Select
                  value={menuForm.location}
                  onChange={(e) =>
                    setMenuForm({
                      ...menuForm,
                      location: e.target.value as "header" | "footer",
                    })
                  }
                >
                  <option value="header">Header</option>
                  <option value="footer">Footer</option>
                </Select>
                <Input
                  required
                  placeholder="Label (e.g. Shop All)"
                  value={menuForm.label}
                  onChange={(e) => setMenuForm({ ...menuForm, label: e.target.value })}
                />
                <Input
                  required
                  placeholder="URL or Path (e.g. /collections/all)"
                  value={menuForm.urlOrPath}
                  onChange={(e) => setMenuForm({ ...menuForm, urlOrPath: e.target.value })}
                />
                <Input
                  type="number"
                  placeholder="Sort Order"
                  value={menuForm.sortOrder}
                  onChange={(e) =>
                    setMenuForm({ ...menuForm, sortOrder: Number(e.target.value) })
                  }
                />
                <Button type="submit" className="w-full">
                  <Plus className="h-4 w-4" /> Add Menu Item
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Menu Items</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {menus.length === 0 ? (
                <p className="text-xs text-muted-foreground">No menu items yet.</p>
              ) : (
                menus.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between rounded-xl border border-border bg-secondary/40 px-3 py-2 text-sm"
                  >
                    <div className="flex items-center gap-2.5">
                      <Badge variant="secondary">{m.location}</Badge>
                      <span className="font-medium text-foreground">{m.label}</span>
                      <span className="font-mono text-xs text-muted-foreground">{m.urlOrPath}</span>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() =>
                        void runAction(async () => {
                          await adminFetch(`/api/admin/cms/menus/${m.id}`, {
                            method: "DELETE",
                          });
                        })
                      }
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === "slides" ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Add Hero Slide</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await adminFetch("/api/admin/cms/hero-slides", {
                      method: "POST",
                      body: JSON.stringify(slideForm),
                    });
                    setSlideForm({
                      title: "",
                      subtitle: "",
                      desktopImageUrl: "",
                      ctaLabel: "",
                      ctaUrl: "",
                      sortOrder: 0,
                    });
                  });
                }}
              >
                <Input
                  required
                  placeholder="Headline"
                  value={slideForm.title}
                  onChange={(e) => setSlideForm({ ...slideForm, title: e.target.value })}
                />
                <Input
                  placeholder="Subtitle (optional)"
                  value={slideForm.subtitle}
                  onChange={(e) => setSlideForm({ ...slideForm, subtitle: e.target.value })}
                />
                <ImageUploader
                  folder="hero-slides"
                  value={slideForm.desktopImageUrl}
                  onChange={(url) => setSlideForm({ ...slideForm, desktopImageUrl: url })}
                  label="Upload Desktop Image (WebP)"
                />
                <Input
                  placeholder="CTA Label (e.g. Shop Now)"
                  value={slideForm.ctaLabel}
                  onChange={(e) => setSlideForm({ ...slideForm, ctaLabel: e.target.value })}
                />
                <Input
                  placeholder="CTA URL"
                  value={slideForm.ctaUrl}
                  onChange={(e) => setSlideForm({ ...slideForm, ctaUrl: e.target.value })}
                />
                <Button
                  type="submit"
                  className="w-full"
                  disabled={!slideForm.desktopImageUrl}
                >
                  <Plus className="h-4 w-4" /> Create Slide
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Hero Slides</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {slides.length === 0 ? (
                <p className="text-xs text-muted-foreground">No hero slides yet.</p>
              ) : (
                slides.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-secondary/40 p-3"
                  >
                    <div className="flex items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={s.desktopImageUrl}
                        alt={s.title}
                        className="h-12 w-20 rounded-lg object-cover"
                      />
                      <div>
                        <p className="text-sm font-medium text-foreground">{s.title}</p>
                        {s.subtitle ? (
                          <p className="text-xs text-muted-foreground">{s.subtitle}</p>
                        ) : null}
                      </div>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() =>
                        void runAction(async () => {
                          await adminFetch(`/api/admin/cms/hero-slides/${s.id}`, {
                            method: "DELETE",
                          });
                        })
                      }
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === "banners" ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Add Slot Banner</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await adminFetch("/api/admin/cms/banners", {
                      method: "POST",
                      body: JSON.stringify(bannerForm),
                    });
                    setBannerForm({
                      slotKey: "home_top_banner",
                      title: "",
                      imageUrl: "",
                      targetUrl: "",
                    });
                  });
                }}
              >
                <Input
                  required
                  placeholder="Slot Key (e.g. home_mid_banner)"
                  value={bannerForm.slotKey}
                  onChange={(e) => setBannerForm({ ...bannerForm, slotKey: e.target.value })}
                />
                <Input
                  required
                  placeholder="Banner Title"
                  value={bannerForm.title}
                  onChange={(e) => setBannerForm({ ...bannerForm, title: e.target.value })}
                />
                <ImageUploader
                  folder="banners"
                  value={bannerForm.imageUrl}
                  onChange={(url) => setBannerForm({ ...bannerForm, imageUrl: url })}
                  label="Upload Banner Image (WebP)"
                />
                <Input
                  placeholder="Target URL (optional)"
                  value={bannerForm.targetUrl}
                  onChange={(e) => setBannerForm({ ...bannerForm, targetUrl: e.target.value })}
                />
                <Button type="submit" className="w-full" disabled={!bannerForm.imageUrl}>
                  <Plus className="h-4 w-4" /> Create Banner
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Banners</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {banners.length === 0 ? (
                <p className="text-xs text-muted-foreground">No banners yet.</p>
              ) : (
                banners.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-secondary/40 p-3"
                  >
                    <div className="flex items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={b.imageUrl}
                        alt={b.title}
                        className="h-12 w-20 rounded-lg object-cover"
                      />
                      <div>
                        <Badge variant="secondary">{b.slotKey}</Badge>
                        <p className="mt-1 text-sm font-medium text-foreground">{b.title}</p>
                      </div>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() =>
                        void runAction(async () => {
                          await adminFetch(`/api/admin/cms/banners/${b.id}`, {
                            method: "DELETE",
                          });
                        })
                      }
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === "pages" ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Add Static Page</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await adminFetch("/api/admin/cms/pages", {
                      method: "POST",
                      body: JSON.stringify(pageForm),
                    });
                    setPageForm({
                      title: "",
                      slug: "",
                      contentHtml: "",
                      seoTitle: "",
                      isPublished: true,
                    });
                  });
                }}
              >
                <Input
                  required
                  placeholder="Page Title (e.g. Return Policy)"
                  value={pageForm.title}
                  onChange={(e) => setPageForm({ ...pageForm, title: e.target.value })}
                />
                <Input
                  required
                  placeholder="Slug (e.g. return-policy)"
                  value={pageForm.slug}
                  onChange={(e) => setPageForm({ ...pageForm, slug: e.target.value })}
                />
                <Input
                  placeholder="SEO Title (optional)"
                  value={pageForm.seoTitle}
                  onChange={(e) => setPageForm({ ...pageForm, seoTitle: e.target.value })}
                />
                <Textarea
                  placeholder="HTML Content"
                  value={pageForm.contentHtml}
                  onChange={(e) => setPageForm({ ...pageForm, contentHtml: e.target.value })}
                />
                <Button type="submit" className="w-full">
                  <Plus className="h-4 w-4" /> Create Page
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Static Pages</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {pages.length === 0 ? (
                <p className="text-xs text-muted-foreground">No static pages yet.</p>
              ) : (
                pages.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-border bg-secondary/40 px-3 py-2 text-sm"
                  >
                    <div>
                      <span className="font-medium text-foreground">{p.title}</span>
                      <span className="ml-2 font-mono text-xs text-muted-foreground">/{p.slug}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={p.isPublished ? "success" : "secondary"}>
                        {p.isPublished ? "Published" : "Draft"}
                      </Badge>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() =>
                          void runAction(async () => {
                            await adminFetch(`/api/admin/cms/pages/${p.id}`, {
                              method: "DELETE",
                            });
                          })
                        }
                      >
                        <Trash2 className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === "redirects" ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Add 301 Redirect</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await adminFetch("/api/admin/cms/redirects", {
                      method: "POST",
                      body: JSON.stringify(redirectForm),
                    });
                    setRedirectForm({
                      entityType: "page",
                      oldSlug: "",
                      newSlug: "",
                      httpStatus: 301,
                    });
                  });
                }}
              >
                <Select
                  value={redirectForm.entityType}
                  onChange={(e) =>
                    setRedirectForm({
                      ...redirectForm,
                      entityType: e.target.value as "product" | "category" | "page",
                    })
                  }
                >
                  <option value="page">Page</option>
                  <option value="product">Product</option>
                  <option value="category">Category</option>
                </Select>
                <Input
                  required
                  placeholder="Old Slug"
                  value={redirectForm.oldSlug}
                  onChange={(e) => setRedirectForm({ ...redirectForm, oldSlug: e.target.value })}
                />
                <Input
                  required
                  placeholder="New Slug"
                  value={redirectForm.newSlug}
                  onChange={(e) => setRedirectForm({ ...redirectForm, newSlug: e.target.value })}
                />
                <Button type="submit" className="w-full">
                  <Plus className="h-4 w-4" /> Save Redirect
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>SEO Slug Redirects</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {redirects.length === 0 ? (
                <p className="text-xs text-muted-foreground">No redirects configured.</p>
              ) : (
                redirects.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded-xl border border-border bg-secondary/40 px-3 py-2 text-sm"
                  >
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary">{r.entityType}</Badge>
                      <span className="font-mono text-xs text-muted-foreground">{r.oldSlug}</span>
                      <span className="text-muted-foreground">→</span>
                      <span className="font-mono text-xs font-medium text-foreground">{r.newSlug}</span>
                      <Badge variant="secondary">{r.httpStatus}</Badge>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() =>
                        void runAction(async () => {
                          await adminFetch(`/api/admin/cms/redirects/${r.id}`, {
                            method: "DELETE",
                          });
                        })
                      }
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
