# Headless Single-Tenant E-Commerce Engine — Architecture & Logic Specification

> **Document Purpose:** Single source of truth for system architecture, tech stack, folder structure, business logic, data flows, state machines, and phased implementation rules. Designed to be human-editable for future changes and structured cleanly so an AI coding agent can implement, extend, and test it unambiguously.
> **Scope:** v1 Physical Products Only | Single-Tenant Cloneable Boilerplate | `/admin` + Backend API in One Repo | Detached Storefront via API.

---

## 1. Finalized Tech Stack & Architecture Topology

### 1.1 Core Stack Decisions
- **Framework:** **Next.js (App Router)** with **TypeScript** (strict mode) — hosts both `/admin` UI and all backend API/webhook routes in a single codebase.
- **Database:** **PostgreSQL** (single primary database) — chosen for strict ACID transactions, row-level locking (`FOR UPDATE`), `NUMERIC` financial precision, `JSONB` flexibility for dynamic variants/specs, and window/CTE analytics queries.
- **ORM & Migrations:** **Drizzle ORM** (or Prisma) with versioned SQL migrations and strict TypeScript schema inference.
- **Validation:** **Zod** for all API payloads, query filters, environment variables, and bulk import rows.
- **Admin UI & Styling:** **Tailwind CSS** + **shadcn/ui** (and compatible **21st.dev** React blocks) + **Motion** (`motion/react`) for smooth drawers, modals, and micro-interactions.
- **Media Processing & Storage:** **Sharp** (server-side auto-resize + WebP conversion) + **S3-compatible Object Storage / CDN** (e.g., Cloudflare R2 / AWS S3). **Never store binary images or videos inside PostgreSQL.**
- **Background Jobs / Timers:** Scheduled cron endpoint/worker (secured via secret token) for releasing expired X-minute checkout stock reservations, purging stale 30-day guest carts/wishlists, and aggregating analytics.

### 1.2 Deployment Model
- **Single-Tenant Boilerplate:** Cloned once per e-commerce website project. No multi-store `store_id` isolation or store-switcher UI is needed.
- **Unified App + Detached Frontend:**
  - `/admin/*`: Admin Dashboard UI (protected by RBAC, HTTP-only cookies, CSRF protection, optional TOTP 2FA).
  - `/api/admin/*`: Authenticated admin endpoints for catalog, orders, returns, CMS, wallets, ad spend, audit logs, and analytics.
  - `/api/v1/*`: Public/customer storefront REST APIs (rate-limited, CORS-enabled, scoped by Publishable API Key + optional Customer Auth/Session Token).
  - `/api/webhooks/*`: Idempotent webhook receivers for payment gateways and courier providers.
  - `/api/cron/*`: Secured internal cron handlers for expiration and cleanup tasks.

### 1.3 Recommended Repository Folder Structure
```text
src/
├── app/
│   ├── admin/                  # Admin Dashboard UI pages & print layouts (/admin/*)
│   │   ├── (auth)/login/       # Admin login & 2FA verification
│   │   ├── (dashboard)/        # Protected admin routes (orders, products, cms, analytics, etc.)
│   │   └── print/              # POS thermal receipt, digital cash memo, packing slip views
│   ├── api/
│   │   ├── admin/              # Private admin REST/action endpoints
│   │   ├── v1/                 # Public & customer storefront APIs
│   │   ├── webhooks/           # Payment & courier webhook receivers
│   │   └── cron/               # Stock reservation expiry & cleanup jobs
├── db/
│   ├── schema/                 # Modular PostgreSQL table definitions
│   ├── migrations/             # Generated SQL migrations
│   ├── seed.ts                 # Default warehouse, roles, and store_settings seed
│   └── index.ts                # PostgreSQL connection pool & transaction helper
├── modules/                    # Domain business logic (framework-agnostic services)
│   ├── auth/                   # Staff RBAC, 2FA, Customer OTP/JWT, session merge
│   ├── catalog/                # Categories, brands, dynamic variants, specs, reviews
│   ├── inventory/              # Warehouses, stock locking, X-min reservation timer
│   ├── wallet/                 # Phone-linked Store Credit & Loyalty Coins ledger
│   ├── checkout/               # Carts, shipping zones/rates, checkout state machine
│   ├── orders/                 # Order lifecycle, COGS snapshots, POS/memo data
│   ├── courier/                # Modular courier adapters, 1-click booking, RTO sync
│   ├── returns/                # Return window, proofs, restock toggle, linked exchanges
│   ├── cms/                    # Menus, hero slides, banners, static pages, 301 redirects
│   ├── analytics/              # Bot-filtered funnel events, attribution, net profit math
│   └── media/                  # Sharp WebP pipeline, video validation, R2/S3 uploader
└── lib/                        # Shared utilities (Zod schemas, phone normalizer, audit logger)
```

---

## 2. Core Data Model & Schema Guidelines

### 2.1 Access, Roles & Audit Trail
- `staff_users`: `id`, `name`, `email`, `password_hash`, `role_id`, `totp_secret` (nullable), `is_active`, `created_at`.
- `roles`: `id`, `name` (`super_admin`, `order_manager`, `catalog_editor`), `permissions_json` (`JSONB`).
- `audit_logs` *(append-only)*: `id`, `actor_type` (`staff`, `customer`, `system`, `webhook`), `actor_id`, `action` (e.g., `PRICE_UPDATED`, `STOCK_ADJUSTED`, `REFUND_ISSUED`, `WALLET_ADJUSTED`), `entity_type`, `entity_id`, `before_json` (`JSONB`), `after_json` (`JSONB`), `ip_address`, `created_at`.
  - *Rule:* Any mutation to prices, stock, order status, refunds, or wallet balances must write an audit log entry inside the same transaction.

### 2.2 Catalog, Dynamic Variants & Reviews
- `categories`: `id`, `parent_id` (nullable self-reference for hierarchical tree), `name`, `slug`, `image_url`, `seo_title`, `seo_description`, `og_image_url`, `sort_order`, `is_active`.
- `brands`: `id`, `name`, `slug`, `logo_url`, `is_active`.
- `products`: `id`, `category_id`, `brand_id` (nullable), `title`, `slug`, `description_html`, `base_price` (`NUMERIC(12,2)`), `compare_at_price` (nullable `NUMERIC(12,2)`), `cost_price` (nullable default `NUMERIC(12,2)`), `is_preorder` (boolean), `is_active`, `is_featured`, `seo_title`, `seo_description`, `og_image_url`, `created_at`, `updated_at`.
- `product_options`: `id`, `product_id`, `name` (e.g., `Color`, `Size`, `Storage`), `values_json` (`JSONB`, e.g., `["Black", "Silver"]`), `sort_order`.
- `product_variants`: `id`, `product_id`, `sku` (unique), `option_values_json` (`JSONB`, e.g., `{"Color": "Black", "Storage": "256GB"}`), `price` (`NUMERIC(12,2)`), `compare_at_price` (nullable `NUMERIC(12,2)`), `cost_price` (`NUMERIC(12,2)`), `weight_grams`, `image_url`, `is_preorder` (boolean), `is_active`.
- `product_specs`: `id`, `product_id`, `spec_key` (e.g., `Warranty`, `Fabric`), `spec_value`, `sort_order`.
- `product_reviews`: `id`, `product_id`, `customer_id` (nullable), `reviewer_name`, `rating` (`1..5`), `comment`, `status` (`pending`, `approved`, `rejected`), `created_at`.

### 2.3 Multi-Warehouse-Ready Inventory & Reservations
- `warehouses`: `id`, `name`, `code`, `is_default` (boolean), `is_active`.
  - *v1 Rule:* Seed one default warehouse (`is_default = true`). Keep `/admin` UI single-stock friendly in v1 while structuring queries around `warehouse_id` so multi-warehouse can be enabled later without schema breakage.
- `inventory_levels`: `id`, `warehouse_id`, `variant_id`, `available_qty` (integer >= 0), `reserved_qty` (integer >= 0), `low_stock_threshold` (integer), `updated_at`.
  - *Invariant:* `available_qty >= 0` and `reserved_qty >= 0`. Sellable stock = `available_qty` (plus `is_preorder = true` allowance).
- `stock_reservations`: `id`, `variant_id`, `warehouse_id`, `checkout_session_id` / `order_id` (nullable), `quantity`, `expires_at`, `status` (`active`, `converted`, `released`, `expired`).

### 2.4 Customers, Guest Sessions & Phone-Linked Wallets
- `customers`: `id`, `name`, `phone` (normalized canonical format, indexed/unique), `email` (nullable), `password_hash` (nullable for guest/OTP-only), `is_verified`, `risk_flag` (`normal`, `watch`, `blocked`), `created_at`.
- `customer_addresses`: `id`, `customer_id`, `label`, `recipient_name`, `phone`, `address_line`, `zone_id` (nullable), `is_default`.
- `customer_wallets`: `id`, `phone` (normalized canonical phone, unique), `customer_id` (nullable, linked automatically when account matches phone), `credit_balance` (`NUMERIC(12,2)`, from refunds/adjustments), `coin_balance` (integer, loyalty coins), `updated_at`.
  - *Rule:* Store Credit and Loyalty Coins are anchored to the normalized **phone number** so both guest and registered buyers can check and redeem them via phone verification/OTP at checkout.
- `wallet_transactions` *(append-only)*: `id`, `wallet_id`, `currency_type` (`credit`, `coin`), `delta_amount` (`NUMERIC(12,2)`), `balance_after` (`NUMERIC(12,2)`), `reason_type` (`order_reward`, `coin_redemption`, `refund_credit`, `admin_adjustment`, `order_payment`), `reference_id` (nullable), `note` (nullable), `created_at`.
- `carts` & `cart_items`: Created lazily only when a user or guest (`session_token`) adds an item. On login, guest cart merges into customer cart (`session_token` items merged/deduplicated).
- `wishlists` & `wishlist_items`: Supports both logged-in `customer_id` and guest `session_token`; merges on login.

### 2.5 Shipping Zones, Orders, Fulfillment & Returns/Exchanges
- `shipping_zones`: `id`, `name` (e.g., `Inside Dhaka`, `Outside Dhaka`), `regions_json` (`JSONB`), `is_active`.
- `shipping_rates`: `id`, `zone_id`, `name`, `rate_type` (`flat`, `weight_based`, `cart_subtotal_tier`), `base_fee` (`NUMERIC(12,2)`), `per_kg_fee` (nullable `NUMERIC(12,2)`), `free_above_amount` (nullable `NUMERIC(12,2)`), `is_active`.
- `orders`: `id`, `order_number` (unique human-readable), `customer_id` (nullable), `customer_phone`, `customer_name`, `shipping_address_json` (`JSONB`), `shipping_zone_id`, `subtotal_amount`, `discount_amount`, `shipping_fee`, `wallet_credit_used`, `coins_redeemed`, `coin_discount_amount`, `total_amount`, `payment_method` (`cod`, `online`, `hybrid`), `payment_status` (`unpaid`, `pending_delivery_fee`, `paid`, `partially_refunded`, `refunded`), `order_status` (`pending_delivery_fee`, `pending`, `confirmed`, `packed`, `shipped`, `delivered`, `pending_restock_inspection`, `returned`, `exchanged`, `cancelled`), `utm_source`, `utm_medium`, `utm_campaign`, `reservation_expires_at` (nullable), `delivered_at` (nullable), `parent_order_id` (nullable, for linked exchange orders), `created_at`.
- `order_items`: `id`, `order_id`, `variant_id`, `product_title_snapshot`, `variant_label_snapshot`, `sku_snapshot`, `quantity`, `unit_price`, `cost_price_snapshot` *(mandatory for accurate COGS/margin)*, `line_total`.
- `courier_shipments`: `id`, `order_id`, `courier_provider`, `tracking_code`, `cod_amount`, `courier_status`, `raw_payload_json` (`JSONB`), `booked_at`, `updated_at`.
- `return_requests`: `id`, `order_id`, `request_type` (`return`, `exchange`), `initiated_by` (`customer`, `admin`), `status` (`requested`, `approved`, `rejected`, `completed`), `reason`, `refund_method` (nullable: `store_credit`, `manual_payout`), `payout_reference` (nullable, e.g., bKash/bank txn ID), `exchange_order_id` (nullable), `created_at`, `resolved_at`.
- `return_items`: `id`, `return_request_id`, `order_item_id`, `quantity`, `restock_item` (boolean), `exchange_variant_id` (nullable).
- `return_proofs`: `id`, `return_request_id`, `media_type` (`image`, `video`), `media_url`, `file_size_bytes`.

### 2.6 Typed CMS, SEO Redirects & Analytics
- `store_settings`: Singleton/key-value config (`store_name`, `currency_code`, `currency_symbol`, `stock_reservation_minutes`, `require_prepaid_delivery_fee`, `refunds_enabled`, `return_window_days`, `coins_per_currency_unit`, `coin_redemption_value`, `notifications_config_json`).
- `navigation_menus`: `id`, `location` (`header`, `footer`), `label`, `url_or_path`, `parent_id` (nullable), `sort_order`, `is_active`.
- `hero_slides`: `id`, `title`, `subtitle`, `desktop_image_url`, `mobile_image_url`, `cta_label`, `cta_url`, `starts_at` (nullable), `ends_at` (nullable), `sort_order`, `is_active`.
- `banners`: `id`, `slot_key` (e.g., `home_top_banner`, `home_mid_banner`), `title`, `image_url`, `target_url`, `starts_at` (nullable), `ends_at` (nullable), `is_active`.
- `static_pages`: `id`, `slug` (unique), `title`, `content_html`, `seo_title`, `seo_description`, `og_image_url`, `is_published`.
- `slug_redirects`: `id`, `entity_type` (`product`, `category`, `page`), `old_slug`, `new_slug`, `http_status` (`301`).
- `analytics_events`: `id`, `event_type` (`product_impression`, `product_view`, `wishlist_add`, `cart_add`, `checkout_start`, `purchase`), `product_id` (nullable), `variant_id` (nullable), `order_id` (nullable), `session_id`, `customer_id` (nullable), `utm_source`, `utm_campaign`, `created_at`.
- `ad_spend_logs`: `id`, `spend_date`, `channel` / `utm_source`, `campaign_name` (nullable), `amount` (`NUMERIC(12,2)`), `notes` (nullable).

---

## 3. Core Business Logic & State Machines

### 3.1 Stock Reservation Timer & Prepaid Delivery Fee Flow
1. **Trigger:** Stock reservation starts **only when the customer enters the checkout step** (not when adding to cart).
2. **Locking:** Inside a PostgreSQL transaction with `FOR UPDATE` on `inventory_levels`, verify stock (or `is_preorder`), decrement `available_qty`, increment `reserved_qty`, create `stock_reservations` with `expires_at = now() + X minutes`.
3. **Prepaid Delivery Fee Toggle (`require_prepaid_delivery_fee`):**
   - When **ON**: Order is created with `order_status = 'pending_delivery_fee'`, `payment_status = 'pending_delivery_fee'`, and `reservation_expires_at = now() + X minutes`.
   - If the delivery-fee payment webhook succeeds before `expires_at`: move to `confirmed` and convert reservation (`reserved_qty` decremented, `stock_reservations.status = 'converted'`).
   - If `expires_at` passes without payment: cron job marks order `cancelled`, sets reservation `expired`, and restores `available_qty` while decrementing `reserved_qty`.
4. **Standard Flow (Toggle OFF):** Checkout completion converts reservation into confirmed order (`confirmed` for COD/paid, or held until online payment webhook).

### 3.2 Courier Booking, Delivery & Return-to-Origin (RTO)
- **1-Click Courier Booking:** Admin (single or bulk action) sends shipping details + COD amount to courier API, stores `tracking_code`, sets `order_status = 'shipped'`.
- **Courier Webhook `Delivered`:**
  - Sets `order_status = 'delivered'` and `delivered_at = now()`.
  - Awards **Store Coins** to the customer's phone-linked wallet (`customer_wallets` by `customer_phone`).
- **Courier Webhook `Returned / RTO`:**
  - Sets `order_status = 'pending_restock_inspection'`.
  - **Never** automatically returns items to `available_qty` until staff inspects in `/admin` and explicitly confirms restocking.

### 3.3 Returns, Exchanges & Refunds
- **Eligibility:** Customer-initiated return/exchange requests are allowed only while `now() <= delivered_at + return_window_days`. Admins can create/override requests from `/admin` (e.g., phone calls).
- **Proof Uploads:** Supports images (auto-converted to **WebP** via `sharp`) and short videos with strict MIME and max-size enforcement.
- **Exchange Flow:** Approving an exchange generates a **linked exchange order** (`parent_order_id = original_order.id`), calculates any price difference between old and new variants, and applies per-item `restock_item` toggle.
- **Refund Flow:**
  - Controlled by `refunds_enabled` toggle in `/admin`.
  - **Zero automatic payment gateway reversals or automatic payouts** for security.
  - Supports two modes:
    1. `store_credit`: Adds refund amount to `customer_wallets.credit_balance` keyed by phone number.
    2. `manual_payout`: Records admin-entered payout reference (e.g., bKash/Nagad/Bank transfer ID) and marks refund completed.

### 3.4 Anti-Bot & Retention Funnel Analytics
- **Bot Filtering:** Drop events from known crawler/bot user-agents and missing/invalid browser signatures.
- **Deduplication:** Deduplicate `product_impression` and `product_view` by `(session_id, product_id, event_type)` within a rolling **30-minute window**.
- **Funnel & Conversion Reporting:**
  - Tracks logged-in (`customer_id != null`) vs. guest (`customer_id == null`) counts across `product_impression` -> `product_view` -> `wishlist_add` -> `cart_add` -> `checkout_start` -> `purchase`.
  - Supports both **step-by-step drop-off / abandonment** and **attributed conversion windows** (e.g., 7-day / 30-day conversion after wishlist/cart/checkout interaction).
- **Profitability Calculation:**
  - `Gross Revenue` minus `Discounts` and `Coin Redemption Value`
  - `COGS` calculated using `order_items.cost_price_snapshot` (accurate even if product cost changes later)
  - `Net Profit` incorporates `shipping_fee` vs. actual courier/delivery cost (`Delivery Loss` when delivery is subsidized/RTO) and `ad_spend_logs` (`Revenue - COGS - Delivery Loss - Ad Spend`).

---

## 4. Media Pipeline & Print Formats

### 4.1 Media Compression & Upload Rules
- **Images:** Automatically resized (if exceeding max dimensions) and converted to **WebP** via `sharp` before uploading to object storage; only the resulting URL is stored in PostgreSQL.
- **Videos (Return/Exchange Proof):** Enforced max file size and allowed video formats; uploaded via validated storage endpoint without storing binary blobs in PostgreSQL.

### 4.2 Printable Documents in `/admin`
- **POS-Style Thermal Invoice:** Compact receipt layout (`58mm`/`80mm` print CSS) for thermal printers.
- **Digital Cash Memo / Invoice:** Full itemized invoice with order details, customer info, and totals for printing or PDF saving.
- **Packing Slip:** Itemized fulfillment sheet (optionally hiding prices) for warehouse packing.

---

## 5. Phased Implementation Plan for AI Coding Agent

1. **Phase 1 — Foundation & Schema:** Initialize Next.js App Router + TypeScript + PostgreSQL + Drizzle ORM, create all core schemas/migrations, seed default warehouse + RBAC roles + `store_settings`, and implement `audit_logs` helper.
2. **Phase 2 — Auth, Media & Typed CMS:** Build `/admin` auth (HTTP-only cookies, CSRF, RBAC, optional TOTP 2FA), `sharp` WebP upload pipeline, and Typed CMS modules (`navigation_menus`, `hero_slides`, `banners`, `static_pages`, `slug_redirects`) + `/api/v1/cms/*`.
3. **Phase 3 — Catalog, Dynamic Variants & Bulk Import:** Build hierarchical categories, brands, dynamic options/variants matrix generator, custom specs, review moderation, CSV/XLSX bulk import/export, and filterable `/api/v1/products`.
4. **Phase 4 — Cart, Phone-Linked Wallets & Checkout Timer:** Implement lazy guest/user carts & wishlists with login merge, `customer_wallets` (Store Credit + Loyalty Coins by normalized phone), shipping zone/rate calculator, `FOR UPDATE` X-minute stock reservation, prepaid delivery fee state, and cron expiry worker.
5. **Phase 5 — Fulfillment, Courier Webhooks, Returns & Print Views:** Build `/admin` order board, 1-click courier booking + webhook sync (Delivered -> Coin reward; RTO -> Restock inspection), self-service & admin return/exchange flows with proofs, and POS/Cash Memo/Packing Slip print pages.
6. **Phase 6 — Anti-Bot Funnel & Profit Analytics:** Implement deduplicated `/api/v1/events` ingestion, product-level logged-in vs. guest funnel reports, ad spend logging, and Net Profit (`Revenue - COGS - Delivery Loss - Ad Spend`) dashboards.

---

## 6. Instructions for AI Coding Agent

1. **Read this spec first** before creating or altering database tables, API routes, or state transitions.
2. **Preserve invariants:** Never allow negative stock/wallet balances without explicit rule checks, never bypass `audit_logs` on sensitive mutations, and never add automated refund/payout execution unless explicitly added to this spec.
3. **Keep `/admin` and `/api/v1` cleanly separated:** Storefront consumers only interact with `/api/v1/*` and public CMS/catalog endpoints.
4. **UI Conventions:** Use Tailwind CSS + shadcn/ui (and compatible 21st.dev components) + `motion/react` cleanly inside `/admin` without coupling backend business modules in `src/modules/*` to React UI code.
5. **Update this file (`ecommerce_engine_spec.md`)** whenever requirements, schemas, or state machines change so future edits stay synchronized.