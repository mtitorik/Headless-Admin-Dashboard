import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import {
  collectionCreateSchema,
  createCollection,
  listCollections,
} from "@/modules/marketing/marketing.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "products", action: "read" });
    return ok(await listCollections());
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "products",
      action: "create",
    });
    const body = collectionCreateSchema.parse(await req.json());
    return ok(
      await createCollection(body, {
        staffUserId: admin.user.id,
        ipAddress: getClientIp(req),
      }),
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
