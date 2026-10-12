"use client";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

/**
 * Slow-drifting colour fields behind the glass panels. Pure transform animations
 * on pre-blurred radial gradients: no SVG filters, so the page stays smooth.
 */
export function LiquidBackdrop({ className }: { className?: string }) {
  const reduced = useReducedMotion();
  const drift = (dx: number, dy: number) =>
    reduced ? undefined : { x: [0, dx, -dx * 0.6, 0], y: [0, -dy, dy * 0.7, 0], scale: [1, 1.06, 0.97, 1] };
  const t = (dur: number) => ({ duration: dur, repeat: Infinity, ease: "easeInOut" as const });

  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      <motion.div
        className="absolute -left-[12%] top-[-8%] h-[42rem] w-[42rem] rounded-full bg-[radial-gradient(closest-side,rgba(21,103,230,0.5),rgba(21,103,230,0.1)_55%,transparent)] will-change-transform"
        animate={drift(90, 60)}
        transition={t(32)}
      />
      <motion.div
        className="absolute right-[-10%] top-[22%] h-[34rem] w-[34rem] rounded-full bg-[radial-gradient(closest-side,rgba(212,179,106,0.28),rgba(212,179,106,0.06)_55%,transparent)] will-change-transform"
        animate={drift(-70, 80)}
        transition={t(38)}
      />
      <motion.div
        className="absolute left-[30%] bottom-[-14%] h-[36rem] w-[36rem] rounded-full bg-[radial-gradient(closest-side,rgba(230,59,46,0.2),rgba(230,59,46,0.04)_55%,transparent)] will-change-transform"
        animate={drift(60, -70)}
        transition={t(42)}
      />
      <div className="absolute inset-0 grid-bg-dark opacity-60" />
      <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-night to-transparent" />
    </div>
  );
}
