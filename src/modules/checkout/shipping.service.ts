import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { shippingRates, shippingZones } from "@/db/schema";
import { AppError } from "@/lib/api-response";
import { toNumericString } from "@/lib/utils";

export async function listActiveShippingZonesWithRates() {
  const [zones, rates] = await Promise.all([
    db
      .select()
      .from(shippingZones)
      .where(eq(shippingZones.isActive, true))
      .orderBy(asc(shippingZones.name)),
    db
      .select()
      .from(shippingRates)
      .where(eq(shippingRates.isActive, true))
      .orderBy(asc(shippingRates.baseFee)),
  ]);

  return zones.map((z) => ({
    ...z,
    rates: rates.filter((r) => r.zoneId === z.id),
  }));
}

export async function calculateShippingFee(params: {
  zoneId: string;
  subtotalAmount: number;
  totalWeightGrams?: number;
  rateId?: string;
}): Promise<{
  zoneId: string;
  rateId: string;
  rateName: string;
  shippingFee: string;
  isFreeShipping: boolean;
}> {
  const rates = await db
    .select()
    .from(shippingRates)
    .where(
      and(
        eq(shippingRates.zoneId, params.zoneId),
        eq(shippingRates.isActive, true),
        ...(params.rateId ? [eq(shippingRates.id, params.rateId)] : [])
      )
    )
    .orderBy(asc(shippingRates.baseFee));

  const rate = rates[0];
  if (!rate) {
    throw new AppError(
      "No active shipping rate found for selected zone",
      400,
      "SHIPPING_RATE_NOT_FOUND"
    );
  }

  const freeAbove = rate.freeAboveAmount
    ? Number.parseFloat(rate.freeAboveAmount)
    : null;

  if (freeAbove !== null && params.subtotalAmount >= freeAbove) {
    return {
      zoneId: params.zoneId,
      rateId: rate.id,
      rateName: rate.name,
      shippingFee: "0.00",
      isFreeShipping: true,
    };
  }

  const baseFee = Number.parseFloat(rate.baseFee);
  let fee = baseFee;

  if (rate.rateType === "weight_based" && rate.perKgFee) {
    const kg = Math.ceil(Math.max(0, params.totalWeightGrams ?? 0) / 1000);
    const extraKg = Math.max(0, kg - 1);
    fee = baseFee + extraKg * Number.parseFloat(rate.perKgFee);
  }

  return {
    zoneId: params.zoneId,
    rateId: rate.id,
    rateName: rate.name,
    shippingFee: toNumericString(fee),
    isFreeShipping: false,
  };
}
