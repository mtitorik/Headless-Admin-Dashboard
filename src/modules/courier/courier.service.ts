import { and, eq, inArray } from "drizzle-orm";
import { withTransaction } from "@/db";
import {
  courierShipments,
  orderItems,
  orders,
  webhookEvents,
} from "@/db/schema";
import { AppError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { getStoreSettings } from "@/modules/cms/cms.service";
import { mutateWalletInTx } from "@/modules/wallet/wallet.service";
import { getCourierAdapter } from "./courier.adapter";

/**
 * 1-Click single or bulk courier booking.
 * Sends order shipping details + COD amount to modular courier adapter,
 * stores tracking_code in courier_shipments, and moves order to `shipped`.
 */
export async function bookOrdersToCourier(
  input: { orderIds: string[]; courierProvider: string },
  ctx: { staffUserId: string; ipAddress?: string }
) {
  const adapter = getCourierAdapter(input.courierProvider);

  return withTransaction(async (tx) => {
    const targetOrders = await tx
      .select()
      .from(orders)
      .where(inArray(orders.id, input.orderIds));

    if (targetOrders.length === 0) {
      throw new AppError("No matching orders found", 404, "ORDERS_NOT_FOUND");
    }

    const bookedShipments = [];

    for (const order of targetOrders) {
      if (!["confirmed", "packed", "pending"].includes(order.orderStatus)) {
        continue;
      }

      const items = await tx
        .select()
        .from(orderItems)
        .where(eq(orderItems.orderId, order.id));

      const codAmount =
        order.paymentStatus === "paid" ? "0.00" : order.totalAmount;

      const booking = await adapter.bookShipment({
        orderNumber: order.orderNumber,
        recipientName: order.shippingAddressJson.recipientName,
        recipientPhone: order.shippingAddressJson.phone,
        addressLine: order.shippingAddressJson.addressLine,
        codAmount,
        itemSummary: items
          .map((i) => `${i.productTitleSnapshot} x${i.quantity}`)
          .join(", "),
      });

      const [shipment] = await tx
        .insert(courierShipments)
        .values({
          orderId: order.id,
          courierProvider: adapter.providerKey,
          trackingCode: booking.trackingCode,
          codAmount,
          courierStatus: booking.courierStatus,
          rawPayloadJson: booking.rawPayload,
        })
        .returning();

      await tx
        .update(orders)
        .set({
          orderStatus: "shipped",
          actualDeliveryCost:
            order.actualDeliveryCost ?? booking.estimatedDeliveryCost,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, order.id));

      await writeAuditLog(tx, {
        actorType: "staff",
        actorId: ctx.staffUserId,
        action: "COURIER_BOOKED",
        entityType: "order",
        entityId: order.id,
        beforeJson: { orderStatus: order.orderStatus },
        afterJson: {
          orderStatus: "shipped",
          courierProvider: adapter.providerKey,
          trackingCode: booking.trackingCode,
          codAmount,
        },
        ipAddress: ctx.ipAddress ?? null,
      });

      bookedShipments.push(shipment!);
    }

    return {
      bookedCount: bookedShipments.length,
      shipments: bookedShipments,
    };
  });
}

/**
 * Idempotent courier status webhook receiver (Section 3.2):
 * - `delivered`: marks order `delivered`, sets `delivered_at`, awards Loyalty Coins to phone-linked wallet.
 * - `returned` / `rto`: marks order `pending_restock_inspection` (NEVER auto-restocks!).
 */
export async function handleCourierWebhook(input: {
  provider: string;
  eventId: string;
  trackingCode: string;
  status: "in_transit" | "delivered" | "returned" | "rto" | "cancelled";
  actualDeliveryCost?: string;
  rawPayload: Record<string, unknown>;
  ipAddress?: string;
}) {
  const settings = await getStoreSettings();

  return withTransaction(async (tx) => {
    const [existingEvent] = await tx
      .select()
      .from(webhookEvents)
      .where(
        and(
          eq(webhookEvents.provider, input.provider),
          eq(webhookEvents.eventId, input.eventId)
        )
      )
      .limit(1);

    if (existingEvent) {
      return { deduplicated: true, trackingCode: input.trackingCode };
    }

    await tx.insert(webhookEvents).values({
      provider: input.provider,
      eventId: input.eventId,
      eventType: `courier_${input.status}`,
      payloadJson: input.rawPayload,
    });

    const [shipment] = await tx
      .select()
      .from(courierShipments)
      .where(eq(courierShipments.trackingCode, input.trackingCode))
      .limit(1);

    if (!shipment) {
      throw new AppError(
        `Shipment not found for tracking code ${input.trackingCode}`,
        404,
        "SHIPMENT_NOT_FOUND"
      );
    }

    const [order] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, shipment.orderId))
      .limit(1);

    if (!order) {
      throw new AppError("Order not found for shipment", 404, "ORDER_NOT_FOUND");
    }

    await tx
      .update(courierShipments)
      .set({
        courierStatus: input.status,
        rawPayloadJson: input.rawPayload,
        updatedAt: new Date(),
      })
      .where(eq(courierShipments.id, shipment.id));

    let nextOrderStatus = order.orderStatus;
    let nextPaymentStatus = order.paymentStatus;
    let deliveredAt = order.deliveredAt;
    let coinsAwarded = 0;

    if (input.status === "delivered") {
      nextOrderStatus = "delivered";
      nextPaymentStatus = "paid";
      deliveredAt = new Date();

      const subtotalNum = Number.parseFloat(order.subtotalAmount);
      const rate = Number.parseFloat(settings.coinsPerCurrencyUnit);
      coinsAwarded = Math.floor(subtotalNum * rate);

      if (coinsAwarded > 0) {
        await mutateWalletInTx(tx, {
          phone: order.customerPhone,
          customerId: order.customerId,
          currencyType: "coin",
          deltaAmount: coinsAwarded,
          reasonType: "order_reward",
          referenceId: order.id,
          note: `Delivery reward for ${order.orderNumber}`,
          actorType: "webhook",
          actorId: input.provider,
          ipAddress: input.ipAddress ?? null,
        });
      }
    } else if (input.status === "returned" || input.status === "rto") {
      // Spec Section 3.2: Never auto-restock on RTO; require manual staff inspection!
      nextOrderStatus = "pending_restock_inspection";
    }

    const [updatedOrder] = await tx
      .update(orders)
      .set({
        orderStatus: nextOrderStatus,
        paymentStatus: nextPaymentStatus,
        deliveredAt,
        ...(input.actualDeliveryCost
          ? { actualDeliveryCost: input.actualDeliveryCost }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(orders.id, order.id))
      .returning();

    await writeAuditLog(tx, {
      actorType: "webhook",
      actorId: input.provider,
      action: `COURIER_WEBHOOK_${input.status.toUpperCase()}`,
      entityType: "order",
      entityId: order.id,
      beforeJson: {
        orderStatus: order.orderStatus,
        paymentStatus: order.paymentStatus,
      },
      afterJson: {
        orderStatus: updatedOrder!.orderStatus,
        paymentStatus: updatedOrder!.paymentStatus,
        trackingCode: input.trackingCode,
        coinsAwarded,
      },
      ipAddress: input.ipAddress ?? null,
    });

    return {
      deduplicated: false,
      order: updatedOrder!,
      coinsAwarded,
    };
  });
}
