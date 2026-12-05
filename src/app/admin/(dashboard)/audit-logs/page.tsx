import { desc } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs } from "@/db/schema";
import { AuditLogsTable } from "@/components/admin/audit-logs-table";

export default async function AdminAuditLogsPage() {
  const logs = await db
    .select()
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt))
    .limit(100);

  return (
    <AuditLogsTable
      logs={logs.map((log) => ({
        id: log.id,
        createdAt: log.createdAt.toISOString(),
        actorType: log.actorType,
        action: log.action,
        entityType: log.entityType,
        entityId: log.entityId,
        ipAddress: log.ipAddress,
      }))}
    />
  );
}
