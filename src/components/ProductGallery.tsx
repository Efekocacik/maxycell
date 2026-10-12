"use client";
import Image from "next/image";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { RotateCcw } from "lucide-react";
import { duration, ease } from "@/lib/motion";

/** Front/back viewer: a quick cross-fade with a small scale settle; thumbnails drive the same state. */
export function ProductGallery({ front, back, alt }: { front: string; back: string; alt: string }) {
  const [side, setSide] = useState<"front" | "back">("front");
  const flip = (to: "front" | "back") => setSide(to);

  return (
    <div className="flex flex-col gap-3">
      <div className="card relative aspect-[4/5] overflow-hidden bg-surface-2">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={side}
            className="absolute inset-10 sm:inset-16"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: duration.base, ease: ease.out } }}
            exit={{ opacity: 0, scale: 0.98, transition: { duration: duration.micro, ease: ease.in } }}
          >
            <Image src={side === "front" ? front : back} alt={`${alt} – ${side === "front" ? "ön" : "arka"} yüz`} fill sizes="(max-width: 1024px) 100vw, 50vw" className="object-contain" priority />
          </motion.div>
        </AnimatePresence>
        <button type="button" onClick={() => flip(side === "front" ? "back" : "front")} className="btn btn-glass absolute bottom-4 right-4 !px-4 !py-2.5 text-sm">
          <RotateCcw size={16} /> {side === "front" ? "Arka yüz" : "Ön yüz"}
        </button>
      </div>
      <div className="flex gap-3">
        {([["front", front, "Ön"], ["back", back, "Arka"]] as const).map(([k, src, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => flip(k)}
            aria-pressed={side === k}
            aria-label={`${label} yüz küçük resmi`}
            className={`relative h-20 w-16 overflow-hidden rounded-xl border bg-surface-2 transition-colors ${side === k ? "border-blue-glow" : "border-line hover:border-white/30"}`}
          >
            <Image src={src.replace("-lg", "-sm")} alt="" fill sizes="64px" className="object-contain p-1" />
          </button>
        ))}
      </div>
    </div>
  );
}
