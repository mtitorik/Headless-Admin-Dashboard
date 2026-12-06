import { eq } from "drizzle-orm";
import { type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { staffDashboardLayouts } from "@/db/schema";
import { requireAdminApi } from "@/lib/admin-auth";
import { handleApiError, ok } from "@/lib/api-response";
import {
  DEFAULT_DASHBOARD_LAYOUT,
  mergeDashboardLayout,
} from "@/lib/dashboard-layout";

const widgetConfigSchema = z.object({
  id: z.string().min(1).max(60),
  x: z.number().int().min(0).max(24),
  y: z.number().int().min(0).max(200),
  w: z.number().int().min(2).max(24),
  h: z.number().int().min(2).max(40),
  pinned: z.boolean(),
  hidden: z.boolean(),
});

const putSchema = z.object({
  density: z.enum(["standard", "compact"]).default("standard"),
  trendDays: z.union([z.literal(7), z.literal(15), z.literal(30)]).optional().default(15),
  widgets: z.array(widgetConfigSchema).min(1).max(30),
});

export async function GET(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req);
    const [row] = await db
      .select()
      .from(staffDashboardLayouts)
      .where(eq(staffDashboardLayouts.staffUserId, admin.user.id))
      .limit(1);

    return ok({
      layout: mergeDashboardLayout(row?.layoutJson ?? null),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req);
    const parsed = putSchema.parse(await req.json());
    const normalized = mergeDashboardLayout(parsed);

    await db
      .insert(staffDashboardLayouts)
      .values({
        staffUserId: admin.user.id,
        layoutJson: normalized,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: staffDashboardLayouts.staffUserId,
        set: {
          layoutJson: normalized,
          updatedAt: new Date(),
        },
      });

    return ok({ layout: normalized });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req);
    await db
      .delete(staffDashboardLayouts)
      .where(eq(staffDashboardLayouts.staffUserId, admin.user.id));

    return ok({ layout: DEFAULT_DASHBOARD_LAYOUT });
  } catch (err) {
    return handleApiError(err);
  }
}
