import { type NextRequest, NextResponse } from "next/server";
import {
  buildCorsHeaders,
  getClientIp,
  requirePublishableApiKey,
} from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { getOptionalCustomerFromRequest } from "@/lib/customer-auth";
import {
  createReturnRequest,
  createReturnRequestSchema,
} from "@/modules/returns/returns.service";

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

export async function POST(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const customer = getOptionalCustomerFromRequest(req);
    const body = createReturnRequestSchema.parse(await req.json());
    const created = await createReturnRequest(body, {
      initiatedBy: "customer",
      actorId: customer?.sub ?? "guest",
      ipAddress: getClientIp(req),
    });
    return ok(created, 201, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
