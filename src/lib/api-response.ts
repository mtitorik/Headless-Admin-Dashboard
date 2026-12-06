import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { recordServerCrashNonBlocking } from "@/modules/health/health.service";

export function ok<T>(data: T, status = 200, headers?: HeadersInit) {
  return NextResponse.json({ ok: true, data }, { status, headers });
}

export function fail(
  message: string,
  status = 400,
  code?: string,
  details?: unknown,
  headers?: HeadersInit
) {
  return NextResponse.json(
    {
      ok: false,
      error: {
        message,
        ...(code ? { code } : {}),
        ...(details !== undefined ? { details } : {}),
      },
    },
    { status, headers }
  );
}

export function handleApiError(err: unknown, headers?: HeadersInit) {
  if (err instanceof ZodError) {
    return fail(
      "Validation failed",
      422,
      "VALIDATION_ERROR",
      err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      headers
    );
  }
  if (err instanceof Error) {
    const status =
      "status" in err && typeof (err as { status?: unknown }).status === "number"
        ? ((err as { status: number }).status)
        : 400;
    const code =
      "code" in err && typeof (err as { code?: unknown }).code === "string"
        ? ((err as { code: string }).code)
        : "ERROR";
    if (status >= 500) {
      recordServerCrashNonBlocking(err);
    }
    return fail(err.message, status, code, undefined, headers);
  }
  recordServerCrashNonBlocking(
    err instanceof Error ? err : new Error("Internal server error")
  );
  return fail("Internal server error", 500, "INTERNAL_ERROR", undefined, headers);
}

export class AppError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 400, code = "APP_ERROR") {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
  }
}
