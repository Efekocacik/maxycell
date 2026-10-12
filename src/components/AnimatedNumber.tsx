"use client";
import { useEffect, useRef } from "react";
import { animate, useReducedMotion } from "motion/react";
import { formatPrice } from "@/lib/format";
import { duration, ease } from "@/lib/motion";

/** Price that counts to its new value instead of jumping. Plain text under reduced motion. */
export function AnimatedNumber({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef(value);
  const reduced = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduced || from.current === value) {
      el.textContent = formatPrice(value);
      from.current = value;
      return;
    }
    const controls = animate(from.current, value, {
      duration: duration.base,
      ease: ease.out,
      onUpdate: (v) => {
        el.textContent = formatPrice(v);
      },
      onComplete: () => {
        from.current = value;
      },
    });
    return () => {
      controls.stop();
      from.current = value;
    };
  }, [value, reduced]);

  // Server and first client render show the final value; the effect only animates later changes.
  return <span ref={ref} className={className}>{formatPrice(value)}</span>;
}
