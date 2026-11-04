"use client";
import { motion, useReducedMotion } from "motion/react";
import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { CardGlyph } from "./CardPreview";

/**
 * The card illustration for redirect payments. The customer enters card details on a secure payment page, so this
 * card collects nothing: it shows that the payment is verified with 3-D Secure and what will be charged.
 * It names iyzico only when the caller says the payment really runs on iyzico's own page (`hosted`); every other
 * mode (store redirect, cash on delivery on the home page) shows a neutral card.
 */
export function CardSecureVisual({ amount, caption = "TUTAR", className, hosted = false }: { amount?: string; caption?: string; className?: string; hosted?: boolean }) {
  const reduced = useReducedMotion();
  return (
    <div className={cn("mx-auto w-full max-w-[20.5rem] [perspective:1200px]", className)} aria-hidden="true" data-testid="card-visual">
      <motion.div
        initial={reduced ? false : { opacity: 0, rotateX: 22, y: 16 }}
        animate={{ opacity: 1, rotateX: 0, y: 0 }}
        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        className="[transform-style:preserve-3d]"
      >
        <motion.div
          animate={reduced ? undefined : { y: [0, -6, 0], rotateZ: [0, -0.6, 0] }}
          transition={{ duration: 6, ease: "easeInOut", repeat: Infinity }}
          className="relative aspect-[1.586/1] overflow-hidden rounded-2xl bg-[#101317] p-5 text-white shadow-[0_30px_60px_-24px_rgba(0,0,0,0.8)] ring-1 ring-white/10"
        >
          <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full border-[22px] border-fuchsia-600/40 blur-[2px]" />
          <div className="pointer-events-none absolute -right-10 -top-14 h-44 w-44 rounded-full bg-[radial-gradient(closest-side,rgba(168,85,247,0.35),transparent)]" />
          {!reduced && (
            <motion.div
              className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/15 to-transparent"
              animate={{ x: ["0%", "480%"] }}
              transition={{ duration: 2.4, ease: "easeInOut", repeat: Infinity, repeatDelay: 4.5 }}
            />
          )}
          <div className="relative flex items-start justify-between">
            <span className="whitespace-nowrap text-sm font-semibold">Güvenli ödeme</span>
            <CardGlyph />
          </div>
          <div className="relative mt-5 flex items-center justify-between gap-2 whitespace-nowrap rounded-lg border border-white/25 px-3 py-2 font-mono text-[0.85rem] tracking-[0.08em] sm:text-[1.05rem] sm:tracking-[0.12em]">
            <span className="opacity-60">•••• •••• •••• ••••</span>
            <Lock size={16} className="text-white/80" />
          </div>
          <div className="relative mt-5 flex items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[9px] font-bold tracking-wider text-white/80">DOĞRULAMA</p>
              <p className="truncate text-xs">{hosted ? "iyzico · 3D Secure" : "3D Secure"}</p>
            </div>
            {amount && (
              <div className="text-right">
                <p className="text-[9px] font-bold tracking-wider text-white/80">{caption}</p>
                <p className="text-xs tabular-nums">{amount}</p>
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}
