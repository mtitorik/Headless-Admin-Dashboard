import { desc } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs } from "@/db/schema";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/admin/status-badge";

export default async function AdminAuditLogsPage() {
  const logs = await db
    .select()
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt))
    .limit(100);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-foreground">
          Audit Trail (Append-Only)
        </h1>
        <p className="text-[13.5px] text-muted-foreground">
          Immutable log of sensitive administrative, customer, system, and webhook mutations.
        </p>
      </div>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Recent Entries ({logs.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-secondary/60 text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Timestamp</th>
                <th className="px-4 py-3 font-medium">Actor</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Entity</th>
                <th className="px-4 py-3 font-medium">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {logs.map((log) => (
                <tr key={log.id} className="transition-colors hover:bg-secondary/40">
                  <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-muted-foreground">
                    {log.createdAt.toISOString()}
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusBadge
                      status={log.actorType}
                      tone={
                        log.actorType === "staff"
                          ? "info"
                          : log.actorType === "webhook"
                            ? "warning"
                            : "neutral"
                      }
                    />
                  </td>
                  <td className="px-4 py-2.5 font-mono font-medium text-foreground">
                    {log.action}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-muted-foreground">
                    {log.entityType}:{log.entityId.slice(0, 8)}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-muted-foreground">
                    {log.ipAddress ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
