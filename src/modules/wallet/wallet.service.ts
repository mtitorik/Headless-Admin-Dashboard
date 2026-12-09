import { desc, eq, sql } from "drizzle-orm";
import { db, type DbOrTx, type DbTransaction, withTransaction } from "@/db";
import { customerWallets, walletTransactions } from "@/db/schema";
import { AppError } from "@/lib/api-response";
import { type AuditActorType, writeAuditLog } from "@/lib/audit";
import { normalizePhone } from "@/lib/phone";
import { toNumericString } from "@/lib/utils";

export type WalletCurrency = "credit" | "coin";
export type WalletReason =
  | "order_reward"
  | "coin_redemption"
  | "refund_credit"
  | "admin_adjustment"
  | "order_payment";

export async function getOrCreateWalletByPhone(
  dbOrTx: DbOrTx,
  rawPhone: string,
  customerId?: string | null
) {
  const phone = normalizePhone(rawPhone);
  const [existing] = await dbOrTx
    .select()
    .from(customerWallets)
    .where(eq(customerWallets.phone, phone))
    .limit(1);

  if (existing) {
    if (customerId && !existing.customerId) {
      const [linked] = await dbOrTx
        .update(customerWallets)
        .set({ customerId, updatedAt: new Date() })
        .where(eq(customerWallets.id, existing.id))
        .returning();
      return linked!;
    }
    return existing;
  }

  const [created] = await dbOrTx
    .insert(customerWallets)
    .values({
      phone,
      customerId: customerId ?? null,
      creditBalance: "0.00",
      coinBalance: 0,
    })
    .returning();

  return created!;
}

/**
 * Atomically mutates a phone-anchored wallet inside an active transaction
 * using `FOR UPDATE` locking, appends to `wallet_transactions`, and logs to `audit_logs`.
 * Never allows credit_balance or coin_balance to drop below 0.
 */
export async function mutateWalletInTx(
  tx: DbTransaction,
  input: {
    phone: string;
    customerId?: string | null;
    currencyType: WalletCurrency;
    deltaAmount: number;
    reasonType: WalletReason;
    referenceId?: string | null;
    note?: string | null;
    actorType: AuditActorType;
    actorId?: string | null;
    ipAddress?: string | null;
  }
) {
  const phone = normalizePhone(input.phone);
  const wallet = await getOrCreateWalletByPhone(tx, phone, input.customerId);

  const locked = await tx.execute(
    sql`SELECT id, credit_balance, coin_balance
        FROM customer_wallets
        WHERE id = ${wallet.id}
        FOR UPDATE`
  );

  const row = locked.rows[0] as
    | { id: string; credit_balance: string; coin_balance: number }
    | undefined;

  if (!row) {
    throw new AppError("Wallet not found", 404, "WALLET_NOT_FOUND");
  }

  const beforeCredit = Number.parseFloat(row.credit_balance);
  const beforeCoins = Number(row.coin_balance);

  let nextCredit = beforeCredit;
  let nextCoins = beforeCoins;
  let balanceAfterStr = "0.00";
  let deltaStr = "0.00";

  if (input.currencyType === "credit") {
    nextCredit = Math.round((beforeCredit + input.deltaAmount) * 100) / 100;
    if (nextCredit < 0) {
      throw new AppError(
        "Insufficient store credit balance",
        400,
        "INSUFFICIENT_STORE_CREDIT"
      );
    }
    balanceAfterStr = toNumericString(nextCredit);
    deltaStr = toNumericString(input.deltaAmount);
  } else {
    const coinDelta = Math.trunc(input.deltaAmount);
    nextCoins = beforeCoins + coinDelta;
    if (nextCoins < 0) {
      throw new AppError(
        "Insufficient loyalty coin balance",
        400,
        "INSUFFICIENT_LOYALTY_COINS"
      );
    }
    balanceAfterStr = toNumericString(nextCoins);
    deltaStr = toNumericString(coinDelta);
  }

  const [updated] = await tx
    .update(customerWallets)
    .set({
      creditBalance: toNumericString(nextCredit),
      coinBalance: nextCoins,
      updatedAt: new Date(),
    })
    .where(eq(customerWallets.id, wallet.id))
    .returning();

  const [ledgerEntry] = await tx
    .insert(walletTransactions)
    .values({
      walletId: wallet.id,
      currencyType: input.currencyType,
      deltaAmount: deltaStr,
      balanceAfter: balanceAfterStr,
      reasonType: input.reasonType,
      referenceId: input.referenceId ?? null,
      note: input.note ?? null,
    })
    .returning();

  await writeAuditLog(tx, {
    actorType: input.actorType,
    actorId: input.actorId ?? null,
    action: "WALLET_ADJUSTED",
    entityType: "customer_wallet",
    entityId: wallet.id,
    beforeJson: {
      phone,
      creditBalance: toNumericString(beforeCredit),
      coinBalance: beforeCoins,
    },
    afterJson: {
      phone,
      creditBalance: toNumericString(nextCredit),
      coinBalance: nextCoins,
      currencyType: input.currencyType,
      deltaAmount: deltaStr,
      reasonType: input.reasonType,
      referenceId: input.referenceId ?? null,
    },
    ipAddress: input.ipAddress ?? null,
  });

  return { wallet: updated!, transaction: ledgerEntry! };
}

export async function adminAdjustWallet(
  input: {
    phone: string;
    currencyType: WalletCurrency;
    deltaAmount: number;
    note?: string;
  },
  ctx: { staffUserId: string; ipAddress?: string }
) {
  return withTransaction((tx) =>
    mutateWalletInTx(tx, {
      phone: input.phone,
      currencyType: input.currencyType,
      deltaAmount: input.deltaAmount,
      reasonType: "admin_adjustment",
      note: input.note ?? "Admin manual adjustment",
      actorType: "staff",
      actorId: ctx.staffUserId,
      ipAddress: ctx.ipAddress ?? null,
    })
  );
}

export async function getWalletSummaryByPhone(rawPhone: string) {
  const phone = normalizePhone(rawPhone);
  const [wallet] = await db
    .select()
    .from(customerWallets)
    .where(eq(customerWallets.phone, phone))
    .limit(1);

  if (!wallet) {
    return {
      phone,
      creditBalance: "0.00",
      coinBalance: 0,
      transactions: [],
    };
  }

  const transactions = await db
    .select()
    .from(walletTransactions)
    .where(eq(walletTransactions.walletId, wallet.id))
    .orderBy(desc(walletTransactions.createdAt))
    .limit(50);

  return {
    id: wallet.id,
    phone: wallet.phone,
    creditBalance: wallet.creditBalance,
    coinBalance: wallet.coinBalance,
    transactions,
  };
}

export async function listAdminWallets() {
  const result = await db.execute(sql`
    WITH latest_orders AS (
      SELECT DISTINCT ON (customer_phone)
        customer_phone,
        customer_name,
        shipping_address_json,
        created_at
      FROM orders
      ORDER BY customer_phone, created_at DESC
    ),
    order_stats AS (
      SELECT
        customer_phone,
        COUNT(*)::int AS order_count,
        COALESCE(SUM(total_amount::numeric) FILTER (WHERE order_status != 'cancelled'), 0)::float8 AS total_spent,
        MAX(created_at) AS last_order_at
      FROM orders
      GROUP BY customer_phone
    ),
    all_phones AS (
      SELECT phone FROM customer_wallets
      UNION
      SELECT phone FROM customers
      UNION
      SELECT customer_phone AS phone FROM orders
    )
    SELECT
      COALESCE(cw.id::text, ap.phone) AS id,
      ap.phone,
      COALESCE(cw.customer_id, c.id) AS customer_id,
      COALESCE(NULLIF(TRIM(c.name), ''), NULLIF(TRIM(lo.customer_name), ''), 'Guest Customer') AS customer_name,
      lo.shipping_address_json AS latest_address,
      COALESCE(os.order_count, 0)::int AS order_count,
      COALESCE(os.total_spent, 0)::float8 AS total_spent,
      COALESCE(cw.credit_balance, 0)::numeric(12,2)::text AS credit_balance,
      COALESCE(cw.coin_balance, 0)::int AS coin_balance,
      GREATEST(
        COALESCE(cw.updated_at, to_timestamp(0)),
        COALESCE(c.updated_at, to_timestamp(0)),
        COALESCE(os.last_order_at, to_timestamp(0))
      ) AS updated_at
    FROM all_phones ap
    LEFT JOIN customer_wallets cw ON cw.phone = ap.phone
    LEFT JOIN customers c ON c.phone = ap.phone
    LEFT JOIN latest_orders lo ON lo.customer_phone = ap.phone
    LEFT JOIN order_stats os ON os.customer_phone = ap.phone
    ORDER BY updated_at DESC
    LIMIT 250
  `);

  return (
    result.rows as Array<{
      id: string;
      phone: string;
      customer_id: string | null;
      customer_name: string;
      latest_address: {
        addressLine?: string;
        area?: string;
        city?: string;
      } | null;
      order_count: number;
      total_spent: number;
      credit_balance: string;
      coin_balance: number;
      updated_at: string | Date;
    }>
  ).map((r) => {
    const addr = r.latest_address;
    const addressParts = addr
      ? [addr.addressLine, addr.area, addr.city].filter(Boolean)
      : [];
    return {
      id: r.id,
      phone: r.phone,
      customerId: r.customer_id,
      customerName: r.customer_name,
      address: addressParts.join(", ") || null,
      orderCount: Number(r.order_count ?? 0),
      totalSpent: Number(r.total_spent ?? 0),
      creditBalance: String(r.credit_balance ?? "0.00"),
      coinBalance: Number(r.coin_balance ?? 0),
      updatedAt:
        r.updated_at instanceof Date
          ? r.updated_at.toISOString()
          : String(r.updated_at),
    };
  });
}
