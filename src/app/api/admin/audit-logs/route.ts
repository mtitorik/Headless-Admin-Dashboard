import { desc } from "drizzle-orm";
import { type NextRequest } from "next/server";
import { db } from "@/db";
import { auditLogs } from "@/db/schema";
import { requireAdminApi } from "@/lib/admin-auth";
import { handleApiError, ok } from "@/lib/api-response";

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "audit_logs", action: "read" });
    const limitParam = Number(req.nextUrl.searchParams.get("limit") ?? "100");
    const limit = Math.min(Math.max(1, Number.isFinite(limitParam) ? limitParam : 100), 250);

    const logs = await db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit);

    return ok(logs);
  } catch (err) {
    return handleApiError(err);
  }
}
