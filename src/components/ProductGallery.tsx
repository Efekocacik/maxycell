"use client";
import Image from "next/image";
import { useRef, useState } from "react";
import { gsap } from "@/lib/gsap";
import { RotateCcw } from "lucide-react";

export function ProductGallery({ front, back, alt }: { front: string; back: string; alt: string }) {
  const [side, setSide] = useState<"front" | "back">("front");
  const img = useRef<HTMLDivElement>(null);

  const flip = (to: "front" | "back") => {
    if (to === side) return;
    gsap.timeline()
      .to(img.current, { rotateY: 90, duration: 0.28, ease: "power2.in", onComplete: () => setSide(to) })
      .to(img.current, { rotateY: 0, duration: 0.45, ease: "power3.out" });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="card relative aspect-[4/5] overflow-hidden bg-gradient-to-b from-surface-2 to-white [perspective:1200px]">
        <div className="absolute inset-0 grid-bg opacity-70" />
        <div ref={img} className="absolute inset-8 sm:inset-12 [transform-style:preserve-3d]">
          <Image key={side} src={side === "front" ? front : back} alt={`${alt} – ${side === "front" ? "ön" : "arka"} yüz`} fill sizes="(max-width: 1024px) 100vw, 50vw" className="object-contain drop-shadow-[0_30px_40px_rgba(11,19,36,0.22)]" priority />
        </div>
        <button type="button" onClick={() => flip(side === "front" ? "back" : "front")} className="absolute bottom-4 right-4 btn btn-light !py-2.5 !px-4 text-sm shadow-card">
          <RotateCcw size={16} /> {side === "front" ? "Arka yüz" : "Ön yüz"}
        </button>
      </div>
      <div className="flex gap-3">
        {([["front", front, "Ön"], ["back", back, "Arka"]] as const).map(([k, src, label]) => (
          <button key={k} type="button" onClick={() => flip(k)} className={`relative h-20 w-16 overflow-hidden rounded-xl border bg-surface-2 transition ${side === k ? "border-blue ring-4 ring-blue/15" : "border-line hover:border-ink"}`} aria-label={`${label} yüz`}>
            <Image src={src.replace("-lg", "-sm")} alt="" fill sizes="64px" className="object-contain p-1" />
          </button>
        ))}
      </div>
    </div>
  );
}
