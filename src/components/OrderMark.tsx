"use client";
import { useEffect } from "react";
import { motion } from "motion/react";
import { useCart } from "@/store/cart";
import { duration, ease, spring } from "@/lib/motion";
import { clearDraft } from "@/lib/checkoutDraft";

/** Status badge for the confirmation page: the ring pops in, the glyph draws itself. Decorative: the heading below says the same in words. */
export function OrderMark({ ok }: { ok: boolean }) {
  const tone = ok ? "text-green bg-green-soft" : "text-red bg-red-soft";
  return (
    <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring.pop} className={`mx-auto grid h-16 w-16 place-items-center rounded-full ${tone}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <motion.path d={ok ? "M5 12.5l4.5 4.5L19 7.5" : "M6 6l12 12M18 6L6 18"} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: duration.slow, delay: 0.15, ease: ease.out }} />
      </svg>
    </motion.div>
  );
}

/** Empties the persisted cart once the order is confirmed (card flows keep it until payment succeeds), and the saved checkout form with it. */
export function ClearCartOnConfirm() {
  useEffect(() => {
    useCart.getState().clear();
    clearDraft();
  }, []);
  return null;
}
