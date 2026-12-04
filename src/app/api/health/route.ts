import { sql } from "drizzle-orm";
import { db } from "@/db";
import { handleApiError, ok } from "@/lib/api-response";

export async function GET() {
  try {
    const result = await db.execute(sql`SELECT NOW() AS server_time`);
    const serverTime = result.rows[0]?.server_time ?? null;
    return ok({
      status: "healthy",
      database: "connected",
      serverTime,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
