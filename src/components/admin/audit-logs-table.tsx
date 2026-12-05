"use client";

import * as React from "react";
import { Search } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { StatusBadge } from "@/components/admin/status-badge";

export interface AuditLogEntry {
  id: string;
  createdAt: string;
  actorType: string;
  action: string;
  entityType: string;
  entityId: string;
  ipAddress: string | null;
}

export function AuditLogsTable({ logs }: { logs: AuditLogEntry[] }) {
  const [search, setSearch] = React.useState("");
  const [actorFilter, setActorFilter] = React.useState("all");

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      if (actorFilter !== "all" && log.actorType !== actorFilter) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        log.entityType.toLowerCase().includes(q) ||
        log.entityId.toLowerCase().includes(q) ||
        (log.ipAddress ?? "").toLowerCase().includes(q)
      );
    });
  }, [logs, search, actorFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Filter by action, entity, ID, or IP..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select
          className="w-40"
          value={actorFilter}
          onChange={(e) => setActorFilter(e.target.value)}
        >
          <option value="all">All Actors</option>
          <option value="staff">Staff</option>
          <option value="customer">Customer</option>
          <option value="webhook">Webhook</option>
          <option value="system">System</option>
        </Select>
      </div>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Recent Entries ({filtered.length})</CardTitle>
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
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-muted-foreground"
                  >
                    No audit log entries match this filter.
                  </td>
                </tr>
              ) : (
                filtered.map((log) => (
                  <tr
                    key={log.id}
                    className="transition-colors hover:bg-secondary/40"
                  >
                    <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-muted-foreground">
                      {new Date(log.createdAt).toLocaleString()}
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
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
