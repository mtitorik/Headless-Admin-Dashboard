import { and, eq, sql } from "drizzle-orm";
import { type DbOrTx, withTransaction } from "@/db";
import { inventoryLevels, warehouses } from "@/db/schema";
import { AppError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";

export async function getDefaultWarehouse(dbOrTx: DbOrTx) {
  const [wh] = await dbOrTx
    .select()
    .from(warehouses)
    .where(and(eq(warehouses.isDefault, true), eq(warehouses.isActive, true)))
    .limit(1);

  if (!wh) {
    throw new AppError(
      "Default warehouse is not configured. Run database seed first.",
      500,
      "DEFAULT_WAREHOUSE_MISSING"
    );
  }
  return wh;
}

export async function ensureInventoryLevel(
  dbOrTx: DbOrTx,
  warehouseId: string,
  variantId: string,
  initialAvailableQty = 0,
  lowStockThreshold = 5
) {
  const [existing] = await dbOrTx
    .select()
    .from(inventoryLevels)
    .where(
      and(
        eq(inventoryLevels.warehouseId, warehouseId),
        eq(inventoryLevels.variantId, variantId)
      )
    )
    .limit(1);

  if (existing) return existing;

  const [created] = await dbOrTx
    .insert(inventoryLevels)
    .values({
      warehouseId,
      variantId,
      availableQty: Math.max(0, initialAvailableQty),
      reservedQty: 0,
      lowStockThreshold,
    })
    .returning();

  return created!;
}

/**
 * Adjusts available stock for a variant using PostgreSQL row-level locking (`FOR UPDATE`).
 * Never allows available_qty to drop below 0 and always writes an atomic audit log entry.
 */
export async function adjustVariantStock(
  input: {
    variantId: string;
    warehouseId?: string;
    mode: "set" | "delta";
    quantity: number;
    lowStockThreshold?: number;
    note?: string;
  },
  ctx: { staffUserId: string; ipAddress?: string }
) {
  return withTransaction(async (tx) => {
    const warehouseId =
      input.warehouseId ?? (await getDefaultWarehouse(tx)).id;

    // Ensure row exists before locking
    await ensureInventoryLevel(tx, warehouseId, input.variantId, 0);

    // Lock the inventory_levels row with FOR UPDATE
    const locked = await tx.execute(
      sql`SELECT id, available_qty, reserved_qty, low_stock_threshold
          FROM inventory_levels
          WHERE warehouse_id = ${warehouseId} AND variant_id = ${input.variantId}
          FOR UPDATE`
    );

    const row = locked.rows[0] as
      | {
          id: string;
          available_qty: number;
          reserved_qty: number;
          low_stock_threshold: number;
        }
      | undefined;

    if (!row) {
      throw new AppError("Inventory record not found", 404, "NOT_FOUND");
    }

    const nextAvailable =
      input.mode === "set"
        ? input.quantity
        : Number(row.available_qty) + input.quantity;

    if (nextAvailable < 0) {
      throw new AppError(
        `Insufficient stock: adjustment would result in negative available_qty (${nextAvailable})`,
        400,
        "NEGATIVE_STOCK_FORBIDDEN"
      );
    }

    const nextThreshold = input.lowStockThreshold ?? Number(row.low_stock_threshold);

    const [updated] = await tx
      .update(inventoryLevels)
      .set({
        availableQty: nextAvailable,
        lowStockThreshold: nextThreshold,
        updatedAt: new Date(),
      })
      .where(eq(inventoryLevels.id, row.id))
      .returning();

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "STOCK_ADJUSTED",
      entityType: "inventory_level",
      entityId: row.id,
      beforeJson: {
        variantId: input.variantId,
        warehouseId,
        availableQty: Number(row.available_qty),
        reservedQty: Number(row.reserved_qty),
        lowStockThreshold: Number(row.low_stock_threshold),
      },
      afterJson: {
        variantId: input.variantId,
        warehouseId,
        availableQty: nextAvailable,
        reservedQty: Number(row.reserved_qty),
        lowStockThreshold: nextThreshold,
        note: input.note ?? null,
      },
      ipAddress: ctx.ipAddress ?? null,
    });

    return updated!;
  });
}
