"use client";

export function getCsrfToken(): string {
  if (typeof document === "undefined") return "";
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith("admin_csrf="));
  return match ? decodeURIComponent(match.split("=")[1] ?? "") : "";
}

export async function adminFetch<T>(
  url: string,
  options?: RequestInit
): Promise<T> {
  const method = (options?.method ?? "GET").toUpperCase();
  const headers = new Headers(options?.headers);

  if (!headers.has("Content-Type") && !(options?.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    const csrf = getCsrfToken();
    if (csrf) {
      headers.set("x-csrf-token", csrf);
    }
  }

  const res = await fetch(url, {
    ...options,
    method,
    headers,
    credentials: "include",
  });

  const json = (await res.json()) as {
    ok: boolean;
    data?: T;
    error?: {
      message: string;
      code?: string;
      details?: Array<{ path?: string; message?: string }>;
    };
  };

  if (!res.ok || !json.ok) {
    const detailText = Array.isArray(json.error?.details)
      ? json.error.details
          .map((d) =>
            d?.path ? `${d.path}: ${d.message ?? "invalid"}` : d?.message
          )
          .filter(Boolean)
          .join("; ")
      : "";
    const msg = detailText
      ? `${json.error?.message ?? "Validation failed"} — ${detailText}`
      : (json.error?.message ?? `Request failed (${res.status})`);
    throw new Error(msg);
  }

  return json.data as T;
}
