import type { ShippingAddressSnapshot } from "@/db/schema";

export type ReceiptMode = "admin" | "customer" | "print";

export interface OrderJourneyStep {
  key: string;
  label: string;
  description?: string;
  timestamp?: string | null;
  state: "completed" | "current" | "upcoming" | "warning" | "error";
  metaBadge?: string;
}

export interface OrderReceiptLineItem {
  id: string;
  title: string;
  variantLabel?: string | null;
  sku?: string | null;
  imageUrl?: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  /** Strictly populated ONLY when mode === "admin". Never exposed to customers. */
  costPriceSnapshot?: number | null;
}

export interface OrderStatusReceiptData {
  orderId?: string;
  storeName: string;
  currencySymbol: string;
  orderNumber: string;
  createdAt: string;
  orderStatus: string;
  paymentStatus: string;
  paymentMethodLabel: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  shippingAddressText: string;
  shippingZoneName?: string | null;
  courierProvider?: string | null;
  trackingCode?: string | null;
  courierStatus?: string | null;
  courierUpdatedAt?: string | null;
  items: OrderReceiptLineItem[];
  subtotalAmount: number;
  discountAmount: number;
  walletCreditUsed: number;
  coinsRedeemed: number;
  coinDiscountAmount: number;
  shippingFee: number;
  totalAmount: number;
  amountPaid: number;
  amountDue: number;
  coinsEarnedLabel?: string | null;
  returnEligibilityLabel?: string | null;
  linkedExchangeOrderNumber?: string | null;
  journeySteps: OrderJourneyStep[];
}

export interface EnrichedOrderForReceipt {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  shippingAddressJson: ShippingAddressSnapshot;
  shippingZoneName?: string | null;
  subtotalAmount: string;
  discountAmount: string;
  shippingFee: string;
  walletCreditUsed: string;
  coinsRedeemed: number;
  coinDiscountAmount: string;
  totalAmount: string;
  paymentMethod: "cod" | "online" | "hybrid";
  paymentStatus:
    | "unpaid"
    | "pending_delivery_fee"
    | "paid"
    | "partially_refunded"
    | "refunded";
  orderStatus:
    | "pending_delivery_fee"
    | "pending"
    | "confirmed"
    | "packed"
    | "shipped"
    | "delivered"
    | "pending_restock_inspection"
    | "returned"
    | "exchanged"
    | "cancelled";
  reservationExpiresAt?: Date | null;
  deliveredAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
  linkedExchangeOrderNumber?: string | null;
  items: Array<{
    id: string;
    productTitleSnapshot: string;
    variantLabelSnapshot: string;
    skuSnapshot: string;
    quantity: number;
    unitPrice: string;
    costPriceSnapshot: string;
    lineTotal: string;
    imageUrl?: string | null;
  }>;
  shipments: Array<{
    courierProvider: string;
    trackingCode: string;
    courierStatus: string;
    bookedAt: Date;
    updatedAt: Date;
  }>;
  returns: Array<{
    id: string;
    requestType: "return" | "exchange";
    status: "requested" | "approved" | "rejected" | "completed";
    createdAt: Date;
    resolvedAt: Date | null;
  }>;
}

export interface ReceiptStoreSettings {
  storeName: string;
  currencySymbol: string;
  returnWindowDays: number;
  coinsPerCurrencyUnit: string;
}

function formatPaymentMethodLabel(
  method: EnrichedOrderForReceipt["paymentMethod"],
  walletCreditUsed: number,
  coinsRedeemed: number
): string {
  const usedWallet = walletCreditUsed > 0 || coinsRedeemed > 0;
  if (method === "online") return usedWallet ? "Hybrid (Wallet + Online)" : "Online Gateway";
  if (method === "hybrid") return "Hybrid (Wallet + COD)";
  return usedWallet ? "Hybrid (Wallet + COD)" : "Cash on Delivery";
}

function formatAddressText(addr: ShippingAddressSnapshot): string {
  return [
    addr.addressLine,
    addr.area,
    addr.city,
    addr.postalCode,
  ]
    .filter(Boolean)
    .join(", ");
}

/**
 * Deterministic mapper translating backend engine states (`order_status`,
 * `payment_status`, `reservation_expires_at`, `courier_shipments`, `return_requests`)
 * into consistent Order Journey milestones.
 */
export function buildOrderJourneySteps(
  order: EnrichedOrderForReceipt,
  settings: ReceiptStoreSettings
): OrderJourneyStep[] {
  const latestShipment = order.shipments[0] ?? null;
  const latestReturn = order.returns[0] ?? null;
  const status = order.orderStatus;

  const isCancelled = status === "cancelled";
  const isPendingFee = status === "pending_delivery_fee";
  const isRtoInspection = status === "pending_restock_inspection";
  const isReturned = status === "returned";
  const isExchanged = status === "exchanged";

  const statusRank: Record<string, number> = {
    pending_delivery_fee: 0,
    pending: 1,
    confirmed: 1,
    packed: 2,
    shipped: 3,
    delivered: 4,
    pending_restock_inspection: 4,
    returned: 4,
    exchanged: 4,
    cancelled: 0,
  };
  const rank = statusRank[status] ?? 0;

  // Step 1: Order Placed
  const step1: OrderJourneyStep = {
    key: "placed",
    label: "Order Placed",
    description: isPendingFee
      ? "Awaiting prepaid delivery fee"
      : "Order received by store",
    timestamp: order.createdAt.toISOString(),
    state: "completed",
  };

  if (isCancelled) {
    const expiredTimer = Boolean(order.reservationExpiresAt);
    return [
      step1,
      {
        key: "cancelled",
        label: "Order Cancelled",
        description: expiredTimer
          ? "Auto-cancelled after reservation / delivery fee timer expired"
          : "Order was cancelled and stock released",
        timestamp: order.updatedAt.toISOString(),
        state: "error",
        metaBadge: expiredTimer ? "Timer Expired" : "Cancelled",
      },
    ];
  }

  // Step 2: Payment / Fee Verified
  const step2: OrderJourneyStep = isPendingFee
    ? {
        key: "payment",
        label: "Pending Delivery Fee",
        description: order.reservationExpiresAt
          ? `Stock held until ${order.reservationExpiresAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
          : "Prepaid delivery fee required to confirm",
        timestamp: order.reservationExpiresAt?.toISOString() ?? null,
        state: "warning",
        metaBadge: "Action Required",
      }
    : {
        key: "payment",
        label:
          order.paymentStatus === "paid"
            ? "Payment Verified"
            : "Order Confirmed",
        description:
          order.paymentStatus === "paid"
            ? "Full payment confirmed"
            : "Confirmed for COD fulfillment",
        timestamp: order.createdAt.toISOString(),
        state: rank >= 1 ? "completed" : "upcoming",
      };

  // Step 3: Packed & Ready
  const step3: OrderJourneyStep = {
    key: "packed",
    label: "Packed & Ready",
    description: rank >= 2 ? "Packed at warehouse" : "Queued for warehouse packing",
    timestamp: rank >= 2 ? order.updatedAt.toISOString() : null,
    state: rank > 2 ? "completed" : rank === 2 ? "current" : "upcoming",
  };

  // Step 4: Shipped / In Transit
  const step4: OrderJourneyStep = {
    key: "shipped",
    label: "Shipped / In Transit",
    description: latestShipment
      ? `${latestShipment.courierProvider.toUpperCase()} · ${latestShipment.courierStatus}`
      : "Awaiting courier handoff",
    timestamp: latestShipment ? latestShipment.bookedAt.toISOString() : null,
    state: rank > 3 ? "completed" : rank === 3 ? "current" : "upcoming",
    metaBadge: latestShipment?.trackingCode,
  };

  // Step 5: Terminal / Post-Delivery Branch
  const steps: OrderJourneyStep[] = [step1, step2, step3, step4];

  if (isRtoInspection) {
    steps.push({
      key: "rto_inspection",
      label: "Pending Restock Inspection",
      description:
        "Returned to origin (RTO) by courier — awaiting warehouse staff inspection before restocking",
      timestamp: latestShipment?.updatedAt.toISOString() ?? order.updatedAt.toISOString(),
      state: "warning",
      metaBadge: "RTO Inspection",
    });
    return steps;
  }

  if (isReturned && !latestReturn) {
    steps.push({
      key: "returned_rto",
      label: "Returned (RTO)",
      description: "Warehouse inspection completed",
      timestamp: order.updatedAt.toISOString(),
      state: "warning",
      metaBadge: "Returned",
    });
    return steps;
  }

  const coinsEarned = Math.floor(
    Number.parseFloat(order.subtotalAmount) *
      Number.parseFloat(settings.coinsPerCurrencyUnit)
  );

  steps.push({
    key: "delivered",
    label: "Delivered",
    description:
      order.deliveredAt
        ? coinsEarned > 0
          ? `Delivered · +${coinsEarned} Loyalty Coins awarded`
          : `Delivered · ${settings.returnWindowDays}d return window opened`
        : "Estimated upon courier delivery",
    timestamp: order.deliveredAt?.toISOString() ?? null,
    state:
      status === "delivered" || isExchanged || isReturned
        ? "completed"
        : "upcoming",
  });

  if (latestReturn) {
    steps.push({
      key: "return_exchange",
      label:
        latestReturn.requestType === "exchange"
          ? `Exchange ${latestReturn.status}`
          : `Return ${latestReturn.status}`,
      description: order.linkedExchangeOrderNumber
        ? `Linked exchange order ${order.linkedExchangeOrderNumber}`
        : `Post-delivery ${latestReturn.requestType} request`,
      timestamp:
        latestReturn.resolvedAt?.toISOString() ??
        latestReturn.createdAt.toISOString(),
      state:
        latestReturn.status === "completed" || latestReturn.status === "approved"
          ? "completed"
          : latestReturn.status === "rejected"
            ? "error"
            : "warning",
      metaBadge: order.linkedExchangeOrderNumber ?? latestReturn.status,
    });
  }

  return steps;
}

export function mapOrderToReceiptData(
  order: EnrichedOrderForReceipt,
  settings: ReceiptStoreSettings,
  mode: ReceiptMode
): OrderStatusReceiptData {
  const subtotal = Number.parseFloat(order.subtotalAmount);
  const discount = Number.parseFloat(order.discountAmount);
  const shippingFee = Number.parseFloat(order.shippingFee);
  const walletCreditUsed = Number.parseFloat(order.walletCreditUsed);
  const coinDiscountAmount = Number.parseFloat(order.coinDiscountAmount);
  const totalAmount = Number.parseFloat(order.totalAmount);

  const prepaidWalletPortion = walletCreditUsed + coinDiscountAmount;
  const amountPaid =
    order.paymentStatus === "paid" || order.paymentStatus === "refunded"
      ? subtotal + shippingFee - discount
      : order.paymentStatus === "pending_delivery_fee"
        ? prepaidWalletPortion
        : prepaidWalletPortion;
  const amountDue =
    order.paymentStatus === "paid" || order.paymentStatus === "refunded"
      ? 0
      : totalAmount;

  const latestShipment = order.shipments[0] ?? null;

  const coinsEarned = Math.floor(
    subtotal * Number.parseFloat(settings.coinsPerCurrencyUnit)
  );
  const coinsEarnedLabel =
    coinsEarned > 0
      ? order.deliveredAt
        ? `${coinsEarned} Loyalty Coins awarded to ${order.customerPhone}`
        : `Earn ${coinsEarned} Loyalty Coins upon delivery`
      : null;

  let returnEligibilityLabel: string | null = null;
  if (order.deliveredAt) {
    const deadline = new Date(
      order.deliveredAt.getTime() + settings.returnWindowDays * 24 * 60 * 60 * 1000
    );
    const eligible = new Date() <= deadline;
    returnEligibilityLabel = eligible
      ? `Return/Exchange eligible until ${deadline.toLocaleDateString()}`
      : `Return window (${settings.returnWindowDays} days) ended ${deadline.toLocaleDateString()}`;
  } else {
    returnEligibilityLabel = `${settings.returnWindowDays}-day return/exchange window starts on delivery`;
  }

  return {
    orderId: mode === "customer" ? undefined : order.id,
    storeName: settings.storeName,
    currencySymbol: settings.currencySymbol,
    orderNumber: order.orderNumber,
    createdAt: order.createdAt.toISOString(),
    orderStatus: order.orderStatus,
    paymentStatus: order.paymentStatus,
    paymentMethodLabel: formatPaymentMethodLabel(
      order.paymentMethod,
      walletCreditUsed,
      order.coinsRedeemed
    ),
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    customerEmail: order.customerEmail ?? null,
    shippingAddressText: formatAddressText(order.shippingAddressJson),
    shippingZoneName: order.shippingZoneName ?? null,
    courierProvider: latestShipment?.courierProvider ?? null,
    trackingCode: latestShipment?.trackingCode ?? null,
    courierStatus: latestShipment?.courierStatus ?? null,
    courierUpdatedAt: latestShipment?.updatedAt.toISOString() ?? null,
    items: order.items.map((item) => ({
      id: item.id,
      title: item.productTitleSnapshot,
      variantLabel: item.variantLabelSnapshot,
      sku: item.skuSnapshot,
      imageUrl: item.imageUrl ?? null,
      quantity: item.quantity,
      unitPrice: Number.parseFloat(item.unitPrice),
      lineTotal: Number.parseFloat(item.lineTotal),
      // Strictly strip cost_price_snapshot in customer mode!
      ...(mode === "admin"
        ? { costPriceSnapshot: Number.parseFloat(item.costPriceSnapshot) }
        : {}),
    })),
    subtotalAmount: subtotal,
    discountAmount: discount,
    walletCreditUsed,
    coinsRedeemed: order.coinsRedeemed,
    coinDiscountAmount,
    shippingFee,
    totalAmount,
    amountPaid,
    amountDue,
    coinsEarnedLabel,
    returnEligibilityLabel,
    linkedExchangeOrderNumber: order.linkedExchangeOrderNumber ?? null,
    journeySteps: buildOrderJourneySteps(order, settings),
  };
}
