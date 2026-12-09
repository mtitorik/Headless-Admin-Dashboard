"use client";

import * as React from "react";
import { Clock, Database, Globe, HardDrive, Server } from "lucide-react";
import { BentoBox } from "@/components/admin/bento-grid";
import { Badge } from "@/components/ui/card";
import type { HealthSummaryPayload } from "./health-types";

export function InfrastructureChecksBox({
  infrastructure,
}: {
  infrastructure?: HealthSummaryPayload["infrastructure"];
}) {
  return (
    <BentoBox
      colSpan={{ md: 6, xl: 5 }}
      title="Infrastructure Checks"
      icon={Server}
      bodyClassName="space-y-2.5 text-xs"
    >
      <div className="flex items-center justify-between rounded-xl border border-border p-3">
        <span className="flex items-center gap-2 font-medium">
          <Database className="size-4 text-emerald-500" />
          PostgreSQL Database
        </span>
        <Badge variant="success">{infrastructure?.dbLatencyMs ?? 0} ms</Badge>
      </div>
      <div className="flex items-center justify-between rounded-xl border border-border p-3">
        <span className="flex items-center gap-2 font-medium">
          <Globe className="size-4 text-muted-foreground" />
          Storefront Ping
        </span>
        {infrastructure?.storefrontPing?.configured ? (
          <Badge variant={infrastructure.storefrontPing.ok ? "success" : "danger"}>
            {infrastructure.storefrontPing.ok
              ? `HTTP ${infrastructure.storefrontPing.statusCode} · ${infrastructure.storefrontPing.latencyMs} ms`
              : infrastructure.storefrontPing.error ?? "Failed"}
          </Badge>
        ) : (
          <Badge variant="secondary">Not configured</Badge>
        )}
      </div>
      <div className="flex items-center justify-between rounded-xl border border-border p-3">
        <span className="flex items-center gap-2 font-medium">
          <HardDrive className="size-4 text-muted-foreground" />
          S3 Media Bucket
        </span>
        <Badge variant={infrastructure?.s3Configured ? "success" : "secondary"}>
          {infrastructure?.s3Configured ? "Configured" : "Local / Unset"}
        </Badge>
      </div>
      <div className="flex items-center justify-between rounded-xl border border-border p-3">
        <span className="flex items-center gap-2 font-medium">
          <Server className="size-4 text-muted-foreground" />
          Node Memory (RSS)
        </span>
        <Badge variant="secondary">{infrastructure?.memoryRssMb ?? 0} MB</Badge>
      </div>
      <div className="flex items-center justify-between rounded-xl border border-border p-3">
        <span className="flex items-center gap-2 font-medium">
          <Clock className="size-4 text-muted-foreground" />
          Expired Stock Locks
        </span>
        <Badge
          variant={
            (infrastructure?.expiredStockLocks ?? 0) > 0 ? "warning" : "success"
          }
        >
          {infrastructure?.expiredStockLocks ?? 0} pending
        </Badge>
      </div>
    </BentoBox>
  );
}
