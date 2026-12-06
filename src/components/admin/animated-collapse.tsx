"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";

/**
 * Smoothly slides down and fades in inline panels/cards (e.g. New Product form)
 * using GPU-friendly opacity/transform + height reveal without layout thrash.
 */
export function AnimatedCollapse({
  open,
  children,
  className,
  onEntered,
}: {
  open: boolean;
  children: React.ReactNode;
  className?: string;
  onEntered?: () => void;
}) {
  return (
    <AnimatePresence initial={false}>
      {open ? (
        <motion.div
          initial={{ opacity: 0, height: 0, y: -8 }}
          animate={{ opacity: 1, height: "auto", y: 0 }}
          exit={{ opacity: 0, height: 0, y: -6 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          onAnimationComplete={(definition) => {
            if (definition === "animate" || (typeof definition === "object" && definition !== null && "opacity" in definition && (definition as { opacity?: number }).opacity === 1)) {
              onEntered?.();
            }
          }}
          className={className ? `overflow-hidden ${className}` : "overflow-hidden"}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
