import { pgEnum } from "drizzle-orm/pg-core";

export const actorTypeEnum = pgEnum("actor_type", [
  "staff",
  "customer",
  "system",
  "webhook",
]);

export const reviewStatusEnum = pgEnum("review_status", [
  "pending",
  "approved",
  "rejected",
]);

export const reservationStatusEnum = pgEnum("reservation_status", [
  "active",
  "converted",
  "released",
  "expired",
]);

export const riskFlagEnum = pgEnum("risk_flag", [
  "normal",
  "watch",
  "blocked",
]);

export const walletCurrencyEnum = pgEnum("wallet_currency_type", [
  "credit",
  "coin",
]);

export const walletReasonEnum = pgEnum("wallet_reason_type", [
  "order_reward",
  "coin_redemption",
  "refund_credit",
  "admin_adjustment",
  "order_payment",
]);

export const shippingRateTypeEnum = pgEnum("shipping_rate_type", [
  "flat",
  "weight_based",
  "cart_subtotal_tier",
]);

export const paymentMethodEnum = pgEnum("payment_method", [
  "cod",
  "online",
  "hybrid",
]);

export const paymentStatusEnum = pgEnum("payment_status", [
  "unpaid",
  "pending_delivery_fee",
  "paid",
  "partially_refunded",
  "refunded",
]);

export const orderStatusEnum = pgEnum("order_status", [
  "pending_delivery_fee",
  "pending",
  "confirmed",
  "packed",
  "shipped",
  "delivered",
  "pending_restock_inspection",
  "returned",
  "exchanged",
  "cancelled",
]);

export const returnRequestTypeEnum = pgEnum("return_request_type", [
  "return",
  "exchange",
]);

export const returnInitiatedByEnum = pgEnum("return_initiated_by", [
  "customer",
  "admin",
]);

export const returnStatusEnum = pgEnum("return_status", [
  "requested",
  "approved",
  "rejected",
  "completed",
]);

export const refundMethodEnum = pgEnum("refund_method", [
  "store_credit",
  "manual_payout",
]);

export const proofMediaTypeEnum = pgEnum("proof_media_type", [
  "image",
  "video",
]);

export const menuLocationEnum = pgEnum("menu_location", [
  "header",
  "footer",
]);

export const redirectEntityTypeEnum = pgEnum("redirect_entity_type", [
  "product",
  "category",
  "page",
]);

export const analyticsEventTypeEnum = pgEnum("analytics_event_type", [
  "product_impression",
  "product_view",
  "wishlist_add",
  "cart_add",
  "checkout_start",
  "purchase",
]);
