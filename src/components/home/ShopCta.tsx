"use client";
import Link from "next/link";
import { useRef } from "react";
import { motion, useMotionTemplate, useScroll, useTransform } from "motion/react";
import { ArrowRight } from "lucide-react";
import { DISPATCH_SHORT } from "@/lib/shipping";
import { usePrefersReducedMotion } from "@/lib/usePrefersReducedMotion";

/**
 * Scene 6. A dark panel that starts as an inset rounded card and opens to the full viewport width as it
 * reaches the centre of the screen: the hand-off from the story to the shop. `models` / `families` come from the
 * catalogue (countModels), never typed in: the figure follows the range.
 */
export function ShopCta({ models, families }: { models: number; families: number }) {
  const ref = useRef<HTMLElement>(null);
  const reduced = usePrefersReducedMotion(); // hydration-safe: the style below differs per setting
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start 0.95", "start 0.2"] });
  const inset = useTransform(p, [0, 1], [7, 0]);
  const radius = useTransform(p, [0, 1], [40, 0]);
  const clip = useMotionTemplate`inset(0 ${inset}% round ${radius}px)`;
  const textY = useTransform(p, [0, 1], [40, 0]);
  const textScale = useTransform(p, [0, 1], [0.92, 1]);

  return (
    <section ref={ref} className="relative" aria-label="Koleksiyon">
      <motion.div style={reduced ? undefined : { clipPath: clip }} className="bg-navy py-28 text-white sm:py-40">
        <motion.div style={reduced ? undefined : { y: textY, scale: textScale }} className="container-x text-center">
          <p className="label-mono !text-white/50">{models} model · {families} aile</p>
          <h2 className="display mx-auto mt-6 max-w-4xl text-[clamp(2.6rem,8vw,7.5rem)]">Koleksiyonun tamamı, tek yerde.</h2>
          <p className="mx-auto mt-6 max-w-lg text-lg text-white/65">Pil kodunu yazın ya da aileye göre süzün. {DISPATCH_SHORT}.</p>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <Link href="/urunler" className="btn btn-light !px-8 !py-4 text-base">Mağazaya geç <ArrowRight size={18} /></Link>
            <Link href="/kategori/lityum-dugme" className="btn !border !border-white/25 !text-white hover:!border-white !px-7 !py-4">Lityum CR</Link>
            <Link href="/kategori/alkalin-dugme" className="btn !border !border-white/25 !text-white hover:!border-white !px-7 !py-4">Alkalin AG</Link>
          </div>
        </motion.div>
      </motion.div>
    </section>
  );
}
