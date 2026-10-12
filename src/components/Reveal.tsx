"use client";
import { useRef, useSyncExternalStore, type ReactNode } from "react";
import { motion, useInView } from "motion/react";
import { duration, ease } from "@/lib/motion";

interface Props {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  /** Stagger the direct children (CSS transitions, compositor only) instead of the wrapper. */
  stagger?: boolean | number;
}

const noop = () => () => {};
/** false on the server and during hydration, true afterwards; avoids setState-in-effect. */
const useMounted = () => useSyncExternalStore(noop, () => true, () => false);

/**
 * Scroll reveal. A single block fades up with motion's whileInView; a grid (`stagger`)
 * arms after hydration, so server-rendered content is never hidden when JS is unavailable.
 */
export function Reveal({ children, className = "", delay = 0, y = 20, stagger }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-6% 0px" });
  const armed = useMounted();

  if (stagger) {
    return (
      <div ref={ref} className={`reveal-stagger ${className}`} data-armed={armed} data-visible={inView}>
        {children}
      </div>
    );
  }

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-6% 0px" }}
      transition={{ duration: duration.slow, delay, ease: ease.out }}
    >
      {children}
    </motion.div>
  );
}
