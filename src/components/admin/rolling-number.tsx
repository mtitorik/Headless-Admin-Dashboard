"use client";

import * as React from "react";
import { animate, useMotionValue, useReducedMotion } from "motion/react";

interface ParsedMetric {
  prefix: string;
  num: number;
  decimals: number;
  useGrouping: boolean;
  suffix: string;
}

function parseMetric(value: string | number): ParsedMetric | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    const str = String(value);
    const dotIdx = str.indexOf(".");
    return {
      prefix: "",
      num: value,
      decimals: dotIdx >= 0 ? str.length - dotIdx - 1 : 0,
      useGrouping: false,
      suffix: "",
    };
  }

  const trimmed = value.trim();
  const match = trimmed.match(/^([^\d-]*)(-?[\d,]+(?:\.\d+)?)(.*)$/);
  if (!match) return null;

  const [, prefix = "", rawNum = "", suffix = ""] = match;
  const cleaned = rawNum.replace(/,/g, "");
  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num)) return null;

  const dotIdx = cleaned.indexOf(".");
  return {
    prefix,
    num,
    decimals: dotIdx >= 0 ? cleaned.length - dotIdx - 1 : 0,
    useGrouping: rawNum.includes(","),
    suffix,
  };
}

function formatMetric(val: number, parsed: ParsedMetric): string {
  const formatted = parsed.useGrouping
    ? val.toLocaleString("en-US", {
        minimumFractionDigits: parsed.decimals,
        maximumFractionDigits: parsed.decimals,
      })
    : val.toFixed(parsed.decimals);
  return `${parsed.prefix}${formatted}${parsed.suffix}`;
}

export function RollingNumber({
  value,
  duration = 0.65,
  className,
}: {
  value: string | number;
  duration?: number;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  const parsed = React.useMemo(() => parseMetric(value), [value]);
  const spanRef = React.useRef<HTMLSpanElement | null>(null);
  const motionVal = useMotionValue(0);
  const prevTargetRef = React.useRef<number>(0);

  React.useEffect(() => {
    if (!parsed) return;
    if (prefersReduced) {
      prevTargetRef.current = parsed.num;
      if (spanRef.current) {
        spanRef.current.textContent = formatMetric(parsed.num, parsed);
      }
      return;
    }

    const from = prevTargetRef.current;
    prevTargetRef.current = parsed.num;
    motionVal.set(from);

    const controls = animate(motionVal, parsed.num, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        if (spanRef.current) {
          spanRef.current.textContent = formatMetric(latest, parsed);
        }
      },
    });

    return () => controls.stop();
  }, [parsed, duration, motionVal, prefersReduced]);

  if (!parsed) {
    return <span className={className}>{value}</span>;
  }

  return (
    <span ref={spanRef} className={className}>
      {formatMetric(parsed.num, parsed)}
    </span>
  );
}
