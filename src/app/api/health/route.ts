import { sql } from "drizzle-orm";
import { db } from "@/db";
import { handleApiError, ok } from "@/lib/api-response";

export async function GET() {
  const started = Date.now();
  try {
    const result = await db.execute(sql`SELECT NOW() AS server_time`);
    const dbLatencyMs = Date.now() - started;
    const serverTime = result.rows[0]?.server_time ?? null;
    const mem = process.memoryUsage();
    return ok({
      status: dbLatencyMs > 500 ? "degraded" : "healthy",
      database: "connected",
      dbLatencyMs,
      uptimeSec: Math.round(process.uptime()),
      memoryRssMb: Math.round(mem.rss / 1024 / 1024),
      serverTime,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
