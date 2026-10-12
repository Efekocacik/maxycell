"use client";
import Image from "next/image";
import { useState, type CSSProperties } from "react";
import { AnimatePresence, motion } from "motion/react";
import { RotateCcw } from "lucide-react";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * Front/back viewer on a family tint. The stable outer wrapper carries view-transition-name "product-image",
 * so the photo clicked in the shop glides into this frame; the inner layer cross-fades between the two sides.
 */
export function ProductGallery({ front, back, alt, tint }: { front: string; back: string; alt: string; tint: string }) {
  const [side, setSide] = useState<"front" | "back">("front");

  return (
    <div className="flex flex-col gap-3">
      <div className={cn("relative aspect-[4/5] overflow-hidden rounded-[2rem]", tint)}>
        <div data-vt-main style={{ viewTransitionName: "product-image" } as CSSProperties} className="absolute inset-10 sm:inset-14">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={side}
              className="absolute inset-0"
              initial={{ opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: duration.base, ease: ease.out } }}
              exit={{ opacity: 0, scale: 0.98, transition: { duration: duration.micro, ease: ease.in } }}
            >
              <Image src={side === "front" ? front : back} alt={`${alt} – ${side === "front" ? "ön" : "arka"} yüz`} fill sizes="(max-width: 1024px) 100vw, 50vw" className="object-contain drop-shadow-[0_28px_30px_rgba(12,16,24,0.18)]" priority />
            </motion.div>
          </AnimatePresence>
        </div>
        <button type="button" onClick={() => setSide(side === "front" ? "back" : "front")} className="btn btn-glass absolute bottom-4 right-4 !px-4 !py-2.5 text-sm">
          <RotateCcw size={16} /> {side === "front" ? "Arka yüz" : "Ön yüz"}
        </button>
      </div>
      <div className="flex gap-3">
        {([["front", front, "Ön"], ["back", back, "Arka"]] as const).map(([k, src, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setSide(k)}
            aria-pressed={side === k}
            aria-label={`${label} yüz küçük resmi`}
            className={cn("relative h-20 w-16 overflow-hidden rounded-xl border bg-surface transition-colors", side === k ? "border-ink" : "border-line hover:border-ink/50")}
          >
            <Image src={src.replace("-lg", "-sm")} alt="" fill sizes="64px" className="object-contain p-1" />
          </button>
        ))}
      </div>
    </div>
  );
}
