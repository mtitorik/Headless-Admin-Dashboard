CREATE TABLE "storefront_popups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" varchar(200) NOT NULL,
	"subtitle" text,
	"image_url" text,
	"cta_label" varchar(80),
	"cta_url" varchar(500),
	"coupon_code" varchar(60),
	"trigger_type" varchar(30) DEFAULT 'delay' NOT NULL,
	"trigger_value" integer DEFAULT 5 NOT NULL,
	"frequency" varchar(30) DEFAULT 'once_per_session' NOT NULL,
	"target_page" varchar(40) DEFAULT 'all' NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "storefront_popups_active_idx" ON "storefront_popups" USING btree ("is_active");