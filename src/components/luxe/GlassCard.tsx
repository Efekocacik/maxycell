"use client";
import type { ReactNode } from "react";
import { motion, type HTMLMotionProps } from "motion/react";
import { cn } from "@/lib/utils";

interface GlassCardProps extends Omit<HTMLMotionProps<"div">, "children"> {
  children: ReactNode;
}

/** Quiet panel used by the landing sections: hairline border, faint gradient, no pointer tricks. */
export function GlassCard({ children, className, ...rest }: GlassCardProps) {
  return (
    <motion.div className={cn("glass-flat", className)} {...rest}>
      {children}
    </motion.div>
  );
}
