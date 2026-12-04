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
  return db
    .select()
    .from(customerWallets)
    .orderBy(desc(customerWallets.updatedAt))
    .limit(200);
}
