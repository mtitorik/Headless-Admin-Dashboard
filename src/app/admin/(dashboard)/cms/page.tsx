"use client";

import * as React from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FloatingInput, Input, Select, Textarea } from "@/components/ui/input";
import { ConfirmDeleteButton } from "@/components/admin/confirm-delete-button";
import { ImageUploader } from "@/components/admin/image-uploader";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";
import { useToast } from "@/components/admin/toast";

type Tab = "menus" | "slides" | "banners" | "popups" | "pages" | "redirects";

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

interface StorefrontPopup {
  id: string;
  title: string;
  subtitle: string | null;
  imageUrl: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  couponCode: string | null;
  triggerType: "on_load" | "delay" | "scroll" | "exit_intent";
  triggerValue: number;
  frequency: "once_per_session" | "once_per_day" | "always";
  targetPage: "all" | "home" | "product" | "cart";
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
}

export default function AdminCmsPage() {
  const toast = useToast();
  const [tab, setTab] = React.useState<Tab>("menus");
  const [error, setError] = React.useState<string | null>(null);
  const [menus, setMenus] = React.useState<NavMenu[]>([]);
  const [slides, setSlides] = React.useState<HeroSlide[]>([]);
  const [banners, setBanners] = React.useState<Banner[]>([]);
  const [popups, setPopups] = React.useState<StorefrontPopup[]>([]);
  const [pages, setPages] = React.useState<StaticPage[]>([]);
  const [redirects, setRedirects] = React.useState<SlugRedirect[]>([]);

  const [editingPopupId, setEditingPopupId] = React.useState<string | null>(null);
  const [popupForm, setPopupForm] = React.useState({
    title: "",
    subtitle: "",
    imageUrl: "",
    ctaLabel: "Shop Now",
    ctaUrl: "/collections/all",
    couponCode: "",
    triggerType: "delay" as StorefrontPopup["triggerType"],
    triggerValue: "5",
    frequency: "once_per_session" as StorefrontPopup["frequency"],
    targetPage: "all" as StorefrontPopup["targetPage"],
    startsAt: "",
    endsAt: "",
    isActive: true,
  });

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
      const [m, s, b, pop, p, r] = await Promise.all([
        adminFetch<NavMenu[]>("/api/admin/cms/menus"),
        adminFetch<HeroSlide[]>("/api/admin/cms/hero-slides"),
        adminFetch<Banner[]>("/api/admin/cms/banners"),
        adminFetch<StorefrontPopup[]>("/api/admin/cms/popups"),
        adminFetch<StaticPage[]>("/api/admin/cms/pages"),
        adminFetch<SlugRedirect[]>("/api/admin/cms/redirects"),
      ]);
      setMenus(m);
      setSlides(s);
      setBanners(b);
      setPopups(pop);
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
    <div className="space-y-5">
      <SegmentedTabs
        layoutId="cms-tabs"
        value={tab}
        onChange={setTab}
        items={[
          { value: "menus", label: "Menus", count: menus.length },
          { value: "slides", label: "Hero Slides", count: slides.length },
          { value: "banners", label: "Banners", count: banners.length },
          { value: "popups", label: "Popups", count: popups.length },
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

      {tab === "popups" ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Create / Edit Popup Form */}
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>
                {editingPopupId ? "Edit Storefront Popup" : "Create Storefront Popup"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    const payload = {
                      title: popupForm.title,
                      subtitle: popupForm.subtitle || null,
                      imageUrl: popupForm.imageUrl || null,
                      ctaLabel: popupForm.ctaLabel || null,
                      ctaUrl: popupForm.ctaUrl || null,
                      couponCode: popupForm.couponCode || null,
                      triggerType: popupForm.triggerType,
                      triggerValue: Number.parseInt(popupForm.triggerValue, 10) || 0,
                      frequency: popupForm.frequency,
                      targetPage: popupForm.targetPage,
                      startsAt: popupForm.startsAt || null,
                      endsAt: popupForm.endsAt || null,
                      isActive: popupForm.isActive,
                    };
                    if (editingPopupId) {
                      await adminFetch(`/api/admin/cms/popups/${editingPopupId}`, {
                        method: "PATCH",
                        body: JSON.stringify(payload),
                      });
                      toast.success("Popup updated.");
                    } else {
                      await adminFetch("/api/admin/cms/popups", {
                        method: "POST",
                        body: JSON.stringify(payload),
                      });
                      toast.success("Popup created.");
                    }
                    setEditingPopupId(null);
                    setPopupForm({
                      title: "",
                      subtitle: "",
                      imageUrl: "",
                      ctaLabel: "Shop Now",
                      ctaUrl: "/collections/all",
                      couponCode: "",
                      triggerType: "delay",
                      triggerValue: "5",
                      frequency: "once_per_session",
                      targetPage: "all",
                      startsAt: "",
                      endsAt: "",
                      isActive: true,
                    });
                  });
                }}
              >
                <FloatingInput
                  required
                  label="Popup Headline * (e.g. Get 10% Off Your First Order)"
                  value={popupForm.title}
                  onChange={(e) =>
                    setPopupForm({ ...popupForm, title: e.target.value })
                  }
                />
                <Textarea
                  className="min-h-[68px]"
                  placeholder="Subtitle / offer copy (optional)"
                  value={popupForm.subtitle}
                  onChange={(e) =>
                    setPopupForm({ ...popupForm, subtitle: e.target.value })
                  }
                />
                <ImageUploader
                  folder="popups"
                  value={popupForm.imageUrl}
                  onChange={(url) =>
                    setPopupForm({ ...popupForm, imageUrl: url })
                  }
                  label="Popup Image (Optional, Auto WebP)"
                />
                <div className="grid grid-cols-2 gap-2">
                  <FloatingInput
                    label="Button Label"
                    value={popupForm.ctaLabel}
                    onChange={(e) =>
                      setPopupForm({ ...popupForm, ctaLabel: e.target.value })
                    }
                  />
                  <FloatingInput
                    label="Button Link"
                    value={popupForm.ctaUrl}
                    onChange={(e) =>
                      setPopupForm({ ...popupForm, ctaUrl: e.target.value })
                    }
                  />
                </div>
                <FloatingInput
                  label="Highlight Coupon Code (Optional, e.g. WELCOME10)"
                  className="font-mono uppercase"
                  value={popupForm.couponCode}
                  onChange={(e) =>
                    setPopupForm({
                      ...popupForm,
                      couponCode: e.target.value.toUpperCase(),
                    })
                  }
                />
                <div className="grid grid-cols-2 gap-2">
                  <Select
                    className="h-10"
                    value={popupForm.triggerType}
                    onChange={(e) =>
                      setPopupForm({
                        ...popupForm,
                        triggerType: e.target.value as StorefrontPopup["triggerType"],
                      })
                    }
                  >
                    <option value="delay">Time Delay (sec)</option>
                    <option value="on_load">Immediate on Load</option>
                    <option value="scroll">Scroll Depth (%)</option>
                    <option value="exit_intent">Exit Intent</option>
                  </Select>
                  <FloatingInput
                    type="number"
                    min="0"
                    max="300"
                    label={
                      popupForm.triggerType === "scroll"
                        ? "Scroll %"
                        : "Delay (sec)"
                    }
                    disabled={
                      popupForm.triggerType === "on_load" ||
                      popupForm.triggerType === "exit_intent"
                    }
                    value={popupForm.triggerValue}
                    onChange={(e) =>
                      setPopupForm({
                        ...popupForm,
                        triggerValue: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Select
                    className="h-10"
                    value={popupForm.frequency}
                    onChange={(e) =>
                      setPopupForm({
                        ...popupForm,
                        frequency: e.target.value as StorefrontPopup["frequency"],
                      })
                    }
                  >
                    <option value="once_per_session">Once per Session</option>
                    <option value="once_per_day">Once per Day</option>
                    <option value="always">Every Visit</option>
                  </Select>
                  <Select
                    className="h-10"
                    value={popupForm.targetPage}
                    onChange={(e) =>
                      setPopupForm({
                        ...popupForm,
                        targetPage: e.target.value as StorefrontPopup["targetPage"],
                      })
                    }
                  >
                    <option value="all">All Pages</option>
                    <option value="home">Homepage Only</option>
                    <option value="product">Product Pages</option>
                    <option value="cart">Cart / Checkout</option>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-muted-foreground">
                      Start Date
                    </label>
                    <Input
                      type="date"
                      value={popupForm.startsAt}
                      onChange={(e) =>
                        setPopupForm({ ...popupForm, startsAt: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-muted-foreground">
                      End Date
                    </label>
                    <Input
                      type="date"
                      value={popupForm.endsAt}
                      onChange={(e) =>
                        setPopupForm({ ...popupForm, endsAt: e.target.value })
                      }
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={popupForm.isActive}
                    onChange={(e) =>
                      setPopupForm({ ...popupForm, isActive: e.target.checked })
                    }
                  />
                  Active on Storefront
                </label>
                <div className="flex gap-2">
                  <Button type="submit" className="flex-1">
                    {editingPopupId ? (
                      "Save Changes"
                    ) : (
                      <>
                        <Plus className="size-4" /> Create Popup
                      </>
                    )}
                  </Button>
                  {editingPopupId ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setEditingPopupId(null);
                        setPopupForm({
                          title: "",
                          subtitle: "",
                          imageUrl: "",
                          ctaLabel: "Shop Now",
                          ctaUrl: "/collections/all",
                          couponCode: "",
                          triggerType: "delay",
                          triggerValue: "5",
                          frequency: "once_per_session",
                          targetPage: "all",
                          startsAt: "",
                          endsAt: "",
                          isActive: true,
                        });
                      }}
                    >
                      Cancel
                    </Button>
                  ) : null}
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Right Column: Live Popup Preview + Existing Popups */}
          <div className="space-y-6 lg:col-span-7">
            <Card>
              <CardHeader>
                <CardTitle>Live Modal Preview</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-center rounded-xl border border-dashed border-border bg-secondary/40 p-6">
                  <div className="relative w-full max-w-sm overflow-hidden rounded-2xl border border-border bg-card shadow-xl">
                    <span className="absolute top-2.5 right-2.5 flex size-6 items-center justify-center rounded-full bg-card/80 text-muted-foreground">
                      <X className="size-3.5" />
                    </span>
                    {popupForm.imageUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={popupForm.imageUrl}
                        alt="Popup preview"
                        className="h-36 w-full object-cover"
                      />
                    ) : null}
                    <div className="space-y-2.5 p-5 text-center">
                      <p className="text-base font-semibold tracking-tight text-foreground">
                        {popupForm.title || "Get 10% Off Your First Order"}
                      </p>
                      {popupForm.subtitle ? (
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {popupForm.subtitle}
                        </p>
                      ) : null}
                      {popupForm.couponCode ? (
                        <div className="mx-auto inline-block rounded-lg border border-dashed border-border bg-secondary/60 px-3 py-1 font-mono text-xs font-bold tracking-widest text-foreground">
                          {popupForm.couponCode}
                        </div>
                      ) : null}
                      {popupForm.ctaLabel ? (
                        <div className="pt-1">
                          <span className="inline-flex h-9 w-full items-center justify-center rounded-xl bg-primary px-4 text-xs font-medium text-primary-foreground">
                            {popupForm.ctaLabel}
                          </span>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Configured Popups ({popups.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {popups.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No storefront popups yet. Create one on the left — active popups are served at{" "}
                    <code>/api/v1/cms/popups</code>.
                  </p>
                ) : (
                  popups.map((pop) => (
                    <div
                      key={pop.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary/35 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {pop.imageUrl ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={pop.imageUrl}
                            alt={pop.title}
                            className="size-10 shrink-0 rounded-lg border border-border object-cover"
                          />
                        ) : null}
                        <div className="min-w-0 space-y-1">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {pop.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="secondary">
                              {pop.triggerType === "delay"
                                ? `Delay ${pop.triggerValue}s`
                                : pop.triggerType === "scroll"
                                  ? `Scroll ${pop.triggerValue}%`
                                  : pop.triggerType.replace("_", " ")}
                            </Badge>
                            <Badge variant="secondary">
                              {pop.frequency.replace(/_/g, " ")}
                            </Badge>
                            <Badge variant="secondary">
                              Page: {pop.targetPage}
                            </Badge>
                            {pop.couponCode ? (
                              <Badge variant="success">{pop.couponCode}</Badge>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(async () => {
                              await adminFetch(`/api/admin/cms/popups/${pop.id}`, {
                                method: "PATCH",
                                body: JSON.stringify({ isActive: !pop.isActive }),
                              });
                              toast.success(
                                `Popup ${pop.isActive ? "paused" : "activated"}.`
                              );
                            })
                          }
                          className={`cursor-pointer rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                            pop.isActive
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-secondary text-muted-foreground"
                          }`}
                        >
                          {pop.isActive ? "Active" : "Paused"}
                        </button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Edit popup"
                          onClick={() => {
                            setEditingPopupId(pop.id);
                            setPopupForm({
                              title: pop.title,
                              subtitle: pop.subtitle ?? "",
                              imageUrl: pop.imageUrl ?? "",
                              ctaLabel: pop.ctaLabel ?? "",
                              ctaUrl: pop.ctaUrl ?? "",
                              couponCode: pop.couponCode ?? "",
                              triggerType: pop.triggerType,
                              triggerValue: String(pop.triggerValue ?? 5),
                              frequency: pop.frequency,
                              targetPage: pop.targetPage,
                              startsAt: pop.startsAt ? pop.startsAt.slice(0, 10) : "",
                              endsAt: pop.endsAt ? pop.endsAt.slice(0, 10) : "",
                              isActive: pop.isActive,
                            });
                          }}
                        >
                          <Pencil className="size-3.5 text-muted-foreground" />
                        </Button>
                        <ConfirmDeleteButton
                          title="Delete popup"
                          onConfirm={() =>
                            void runAction(async () => {
                              await adminFetch(`/api/admin/cms/popups/${pop.id}`, {
                                method: "DELETE",
                              });
                              toast.success("Popup deleted.");
                            })
                          }
                        />
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}
    </div>
  );
}
