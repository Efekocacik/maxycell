"use client";
import { useRef, type ReactNode } from "react";
import { motion, useMotionValue, useSpring, useReducedMotion, type HTMLMotionProps } from "motion/react";
import { cn } from "@/lib/utils";

interface GlassCardProps extends Omit<HTMLMotionProps<"div">, "children"> {
  children: ReactNode;
  /** Lower-contrast variant for secondary panels. */
  soft?: boolean;
  /** Tilt toward the pointer in 3D. */
  tilt?: boolean;
}

/**
 * Liquid-glass panel. The specular highlight follows the pointer through the
 * --mx / --my custom properties read by `.glass::before`; `tilt` adds a sprung
 * 3D lean so the slab feels like it has mass.
 */
export function GlassCard({ children, className, soft, tilt, style, ...rest }: GlassCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const srx = useSpring(rx, { stiffness: 140, damping: 16, mass: 0.6 });
  const sry = useSpring(ry, { stiffness: 140, damping: 16, mass: 0.6 });

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
    el.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
    el.style.setProperty("--spec", "1");
    if (tilt && !reduced) {
      ry.set((x - 0.5) * 9);
      rx.set(-(y - 0.5) * 9);
    }
  };
  const onPointerLeave = () => {
    const el = ref.current;
    if (el) {
      el.style.setProperty("--mx", "50%");
      el.style.setProperty("--my", "-20%");
      el.style.setProperty("--spec", "0.85");
    }
    rx.set(0);
    ry.set(0);
  };

  return (
    <motion.div
      ref={ref}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      style={tilt ? { rotateX: srx, rotateY: sry, transformStyle: "preserve-3d", ...style } : style}
      className={cn("glass", soft && "glass-soft", className)}
      {...rest}
    >
      {children}
    </motion.div>
  );
}
