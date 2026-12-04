import type { DbOrTx } from "@/db";
import { auditLogs } from "@/db/schema";

export type AuditActorType = "staff" | "customer" | "system" | "webhook";

export interface AuditLogInput {
  actorType: AuditActorType;
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  beforeJson?: Record<string, unknown> | null;
  afterJson?: Record<string, unknown> | null;
  ipAddress?: string | null;
}

/**
 * Append-only audit log writer.
 * Rule: Always pass the active transaction `tx` for any mutation to prices,
 * stock, order status, refunds, or wallet balances so the audit entry commits
 * atomically with the state change.
 */
export async function writeAuditLog(
  dbOrTx: DbOrTx,
  input: AuditLogInput
): Promise<void> {
  await dbOrTx.insert(auditLogs).values({
    actorType: input.actorType,
    actorId: input.actorId ?? null,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    beforeJson: input.beforeJson ?? null,
    afterJson: input.afterJson ?? null,
    ipAddress: input.ipAddress ?? null,
  });
}
