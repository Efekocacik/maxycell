"use client";
import { AnimatePresence, motion } from "motion/react";
import { Minus, Plus } from "lucide-react";
import { duration, spring } from "@/lib/motion";

export function QuantityStepper({ value, onChange, min = 1, max = 99, size = "md" }: { value: number; onChange: (v: number) => void; min?: number; max?: number; size?: "sm" | "md" }) {
  const box = size === "sm" ? "h-10 w-10" : "h-12 w-12";
  const btn = `${box} grid shrink-0 place-items-center transition-colors hover:bg-white/8 disabled:opacity-35 disabled:hover:bg-transparent`;
  return (
    <div className={`inline-flex items-center rounded-full border border-line bg-surface-2 ${size === "sm" ? "h-10" : "h-12"}`} role="group" aria-label="Adet">
      <motion.button type="button" whileTap={{ scale: 0.88 }} transition={spring.pop} className={`${btn} rounded-l-full`} onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label="Azalt">
        <Minus size={16} />
      </motion.button>
      <span className="relative grid h-full w-10 place-items-center overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={value} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }} transition={{ duration: duration.micro }} className="font-semibold tabular-nums">
            {value}
          </motion.span>
        </AnimatePresence>
        <input
          className="absolute inset-0 w-full bg-transparent text-center text-transparent caret-white outline-none"
          inputMode="numeric"
          value={value}
          onChange={(e) => {
            const n = Number(e.target.value.replace(/\D/g, ""));
            if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n || min)));
          }}
          aria-label="Adet"
        />
      </span>
      <motion.button type="button" whileTap={{ scale: 0.88 }} transition={spring.pop} className={`${btn} rounded-r-full`} onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label="Artır">
        <Plus size={16} />
      </motion.button>
    </div>
  );
}
