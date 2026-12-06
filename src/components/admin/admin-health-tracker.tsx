"use client";

import * as React from "react";
import { usePathname } from "next/navigation";

function getOrCreateSessionId() {
  try {
    const key = "admin_health_session_id";
    let existing = window.sessionStorage.getItem(key);
    if (!existing) {
      existing =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? `adm_${crypto.randomUUID()}`
          : `adm_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem(key, existing);
    }
    return existing;
  } catch {
    return `adm_${Date.now()}`;
  }
}

function sendBeaconPayload(body: unknown) {
  try {
    const json = JSON.stringify(body);
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([json], { type: "application/json" });
      if (navigator.sendBeacon("/api/admin/health/beacon", blob)) return;
    }
    void fetch("/api/admin/health/beacon", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Non-blocking telemetry
  }
}

export function AdminHealthTracker() {
  const pathname = usePathname() || "/admin";
  const sentCrashesRef = React.useRef<Set<string>>(new Set());
  const vitalsSentRef = React.useRef(false);

  // Presence heartbeat on mount, route change, and every 30s when visible
  React.useEffect(() => {
    const sessionId = getOrCreateSessionId();
    const sendHeartbeat = () => {
      if (document.visibilityState === "hidden") return;
      sendBeaconPayload({
        kind: "heartbeat",
        payload: {
          sessionId,
          surface: "admin",
          path: pathname,
        },
      });
    };

    sendHeartbeat();
    const interval = window.setInterval(sendHeartbeat, 30_000);
    return () => window.clearInterval(interval);
  }, [pathname]);

  // Initial Web Vitals & Load Time measurement (once per document load)
  React.useEffect(() => {
    if (vitalsSentRef.current) return;
    vitalsSentRef.current = true;

    let fcpMs: number | null = null;
    let lcpMs: number | null = null;
    let cls = 0;

    let lcpObserver: PerformanceObserver | null = null;
    let paintObserver: PerformanceObserver | null = null;
    let clsObserver: PerformanceObserver | null = null;

    try {
      if (typeof PerformanceObserver !== "undefined") {
        paintObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.name === "first-contentful-paint") {
              fcpMs = Math.round(entry.startTime);
            }
          }
        });
        paintObserver.observe({ type: "paint", buffered: true });

        lcpObserver = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const last = entries[entries.length - 1];
          if (last) lcpMs = Math.round(last.startTime);
        });
        lcpObserver.observe({ type: "largest-contentful-paint", buffered: true });

        clsObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as Array<PerformanceEntry & { value?: number; hadRecentInput?: boolean }>) {
            if (!entry.hadRecentInput && typeof entry.value === "number") {
              cls += entry.value;
            }
          }
        });
        clsObserver.observe({ type: "layout-shift", buffered: true });
      }
    } catch {
      // Unsupported observer in older browsers
    }

    const timer = window.setTimeout(() => {
      try {
        const nav = performance.getEntriesByType("navigation")[0] as
          | PerformanceNavigationTiming
          | undefined;
        const ttfbMs = nav ? Math.max(0, Math.round(nav.responseStart - nav.requestStart)) : null;
        const domLoadMs = nav ? Math.max(0, Math.round(nav.domContentLoadedEventEnd - nav.startTime)) : null;
        const conn = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection;

        sendBeaconPayload({
          kind: "vitals",
          payload: {
            surface: "admin",
            path: window.location.pathname || "/admin",
            ttfbMs,
            fcpMs,
            lcpMs,
            domLoadMs,
            cls: Number(cls.toFixed(4)),
            connectionType: conn?.effectiveType ?? null,
          },
        });
      } finally {
        paintObserver?.disconnect();
        lcpObserver?.disconnect();
        clsObserver?.disconnect();
      }
    }, 2500);

    return () => {
      window.clearTimeout(timer);
      paintObserver?.disconnect();
      lcpObserver?.disconnect();
      clsObserver?.disconnect();
    };
  }, []);

  // Global JS error & unhandled promise rejection capture
  React.useEffect(() => {
    function report(message: string, stack?: string | null) {
      const key = `${message.slice(0, 120)}|${pathname}`;
      if (sentCrashesRef.current.has(key)) return;
      sentCrashesRef.current.add(key);

      sendBeaconPayload({
        kind: "crash",
        payload: {
          surface: "admin",
          source: "frontend",
          severity: "error",
          message: message || "Unhandled client error",
          stack: stack ?? null,
          path: window.location.pathname || pathname,
        },
      });
    }

    function onError(event: ErrorEvent) {
      report(event.message || "Script error", event.error?.stack ?? null);
    }

    function onRejection(event: PromiseRejectionEvent) {
      const reason = event.reason;
      const msg =
        reason instanceof Error
          ? reason.message
          : typeof reason === "string"
            ? reason
            : "Unhandled promise rejection";
      const stack = reason instanceof Error ? reason.stack ?? null : null;
      report(msg, stack);
    }

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, [pathname]);

  return null;
}
