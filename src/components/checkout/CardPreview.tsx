"use client";
import { motion, useReducedMotion } from "motion/react";
import { detectBrand, previewNumber, type CardBrand } from "@/lib/card";
import { cn } from "@/lib/utils";

export function BrandMark({ brand }: { brand: CardBrand }) {
  if (brand === "visa") return <span className="text-xl font-black italic tracking-tight text-white">VISA</span>;
  if (brand === "troy") return <span className="text-lg font-black tracking-tight text-white">troy</span>;
  if (brand === "amex") return <span className="text-sm font-black tracking-wide text-white">AMEX</span>;
  return (
    <span className="relative block h-7 w-11" aria-label={brand === "mastercard" ? "Mastercard" : "Kart"}>
      <span className={cn("absolute left-0 top-0 h-7 w-7 rounded-full", brand === "mastercard" ? "bg-[#eb001b]" : "bg-white/30")} />
      <span className={cn("absolute right-0 top-0 h-7 w-7 rounded-full", brand === "mastercard" ? "bg-[#f79e1b] mix-blend-screen" : "bg-white/15")} />
    </span>
  );
}

interface Props {
  number: string;
  holder: string;
  month: string;
  year: string;
  cvv: string;
  /** Show the back face (when the CVV field is focused). */
  flipped?: boolean;
  className?: string;
}

/** Live credit-card preview: every keystroke updates the embossed number, holder and expiry. */
export function CardPreview({ number, holder, month, year, cvv, flipped = false, className }: Props) {
  const reduced = useReducedMotion();
  const brand = detectBrand(number);
  const shown = previewNumber(number);
  const name = holder.trim() ? holder.toLocaleUpperCase("tr-TR") : "NAME ON CARD";
  const exp = month || year ? `${(month || "MM").padStart(2, "0")}/${year ? year.slice(-2) : "YY"}` : "MM/YY";

  return (
    <div className={cn("mx-auto w-full max-w-[20.5rem] [perspective:1200px]", className)} aria-hidden="true">
      <motion.div
        className="relative aspect-[1.586/1] [transform-style:preserve-3d]"
        animate={{ rotateY: flipped ? 180 : 0 }}
        transition={reduced ? { duration: 0 } : { duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      >
        {/* Front */}
        <div className="absolute inset-0 overflow-hidden rounded-2xl bg-[#101317] p-5 text-white shadow-[0_30px_60px_-24px_rgba(0,0,0,0.8)] ring-1 ring-white/10 [backface-visibility:hidden]">
          <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full border-[22px] border-fuchsia-600/40 blur-[2px]" />
          <div className="pointer-events-none absolute -right-10 -top-14 h-44 w-44 rounded-full bg-[radial-gradient(closest-side,rgba(168,85,247,0.35),transparent)]" />
          <div className="relative flex items-start justify-between">
            <span className="text-sm font-semibold">CreditCard</span>
            <BrandMark brand={brand} />
          </div>
          <div className="relative mt-5 rounded-lg border border-white/25 px-3 py-2 font-mono text-[1.05rem] tracking-[0.12em]">
            {shown.split("").map((ch, i) => (
              <motion.span
                key={`${i}-${ch === "#" ? "p" : "d"}`}
                initial={reduced ? false : { opacity: 0.2, y: 4 }}
                animate={{ opacity: ch === "#" ? 0.45 : 1, y: 0 }}
                transition={{ duration: 0.18 }}
                className="inline-block"
              >
                {ch === " " ? " " : ch}
              </motion.span>
            ))}
          </div>
          <div className="relative mt-5 flex items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[9px] font-bold tracking-wider text-white/80">CARD HOLDER</p>
              <p className="truncate text-xs">{name}</p>
            </div>
            <div className="text-right">
              <p className="text-[9px] font-bold tracking-wider text-white/80">EXPIRES</p>
              <p className="text-xs tabular-nums">{exp}</p>
            </div>
          </div>
        </div>
        {/* Back */}
        <div className="absolute inset-0 overflow-hidden rounded-2xl bg-[#15191f] text-white shadow-[0_30px_60px_-24px_rgba(0,0,0,0.8)] ring-1 ring-white/10 [backface-visibility:hidden] [transform:rotateY(180deg)]">
          <div className="mt-6 h-10 w-full bg-black" />
          <div className="mx-5 mt-5 flex items-center justify-end rounded bg-white/90 px-3 py-2">
            <span className="font-mono text-sm tracking-[0.3em] text-night">{cvv ? cvv.replace(/\d/g, "•") : "•••"}</span>
          </div>
          <p className="mx-5 mt-3 text-[9px] text-white/60">CVV</p>
        </div>
      </motion.div>
    </div>
  );
}
