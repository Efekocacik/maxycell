"use client";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

/**
 * Slow-drifting colour fields behind the glass panels. On desktop an SVG
 * displacement filter bends their edges so the light reads as liquid rather
 * than as flat blobs; on small screens and for reduced-motion users it is a
 * static wash.
 */
export function LiquidBackdrop({ className }: { className?: string }) {
  const reduced = useReducedMotion();
  const drift = (dx: number, dy: number) =>
    reduced ? undefined : { x: [0, dx, -dx * 0.6, 0], y: [0, -dy, dy * 0.7, 0], scale: [1, 1.08, 0.96, 1] };
  const t = (dur: number) => ({ duration: dur, repeat: Infinity, ease: "easeInOut" as const });

  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      <svg className="absolute h-0 w-0" focusable="false">
        <defs>
          <filter id="liquid" x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency="0.004 0.007" numOctaves="2" seed="11" result="noise">
              {!reduced && (
                <animate attributeName="baseFrequency" dur="34s" values="0.004 0.007;0.007 0.004;0.004 0.007" repeatCount="indefinite" />
              )}
            </feTurbulence>
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="90" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
      </svg>

      <div className="absolute inset-0 md:[filter:url(#liquid)]">
        <motion.div
          className="absolute -left-[12%] top-[-8%] h-[42rem] w-[42rem] rounded-full bg-[radial-gradient(closest-side,rgba(21,103,230,0.55),rgba(21,103,230,0.12)_55%,transparent)] blur-2xl"
          animate={drift(90, 60)}
          transition={t(30)}
        />
        <motion.div
          className="absolute right-[-10%] top-[22%] h-[34rem] w-[34rem] rounded-full bg-[radial-gradient(closest-side,rgba(212,179,106,0.32),rgba(212,179,106,0.08)_55%,transparent)] blur-2xl"
          animate={drift(-70, 80)}
          transition={t(36)}
        />
        <motion.div
          className="absolute left-[30%] bottom-[-14%] h-[36rem] w-[36rem] rounded-full bg-[radial-gradient(closest-side,rgba(230,59,46,0.22),rgba(230,59,46,0.05)_55%,transparent)] blur-2xl"
          animate={drift(60, -70)}
          transition={t(40)}
        />
      </div>
      <div className="absolute inset-0 grid-bg-dark opacity-60" />
      <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-night to-transparent" />
    </div>
  );
}
