import { desc } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs } from "@/db/schema";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function AdminAuditLogsPage() {
  const logs = await db
    .select()
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt))
    .limit(100);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-950">
          Audit Trail (Append-Only)
        </h1>
        <p className="text-sm text-zinc-500">
          Immutable log of sensitive administrative, customer, system, and webhook mutations.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Entries ({logs.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">Timestamp</th>
                <th className="px-4 py-2.5 font-medium">Actor</th>
                <th className="px-4 py-2.5 font-medium">Action</th>
                <th className="px-4 py-2.5 font-medium">Entity</th>
                <th className="px-4 py-2.5 font-medium">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-zinc-50/70">
                  <td className="whitespace-nowrap px-4 py-2.5 text-zinc-500">
                    {log.createdAt.toISOString()}
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge variant="secondary">{log.actorType}</Badge>
                  </td>
                  <td className="px-4 py-2.5 font-mono font-medium text-zinc-900">
                    {log.action}
                  </td>
                  <td className="px-4 py-2.5 text-zinc-600">
                    {log.entityType}:{log.entityId.slice(0, 8)}
                  </td>
                  <td className="px-4 py-2.5 text-zinc-500">{log.ipAddress ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
