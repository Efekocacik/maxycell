"use client";
import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { ArrowRight } from "lucide-react";
import { duration, ease } from "@/lib/motion";

/**
 * Scene 1. A 240vh runway with a pinned stage: as you scroll, the two headline lines slide apart,
 * the blister grows out from between them, the canvas washes from sand to lithium blue and the
 * detail caption fades in. Everything is a transform or opacity driven by one progress value.
 */
export function ScrollHero() {
  const ref = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end end"] });

  const tintOpacity = useTransform(p, [0, 1], [0, 1]);
  const lineA = useTransform(p, [0, 0.75], ["0%", "-34%"]);
  const lineB = useTransform(p, [0, 0.75], ["0%", "34%"]);
  const lineOpacity = useTransform(p, [0.45, 0.9], [1, 0.08]);
  const packScale = useTransform(p, [0, 0.85], [0.8, 1.22]);
  const packRotate = useTransform(p, [0, 0.85], [-9, 0]);
  const packY = useTransform(p, [0, 1], ["8%", "-6%"]);
  const captionOpacity = useTransform(p, [0.55, 0.85], [0, 1]);
  const captionY = useTransform(p, [0.55, 0.85], [24, 0]);
  const hintOpacity = useTransform(p, [0, 0.12], [1, 0]);
  const railScale = useTransform(p, [0, 1], [0, 1]);

  const motionStyle = (style: Record<string, unknown>) => (reduced ? undefined : style);

  return (
    <section ref={ref} className={`relative ${reduced ? "min-h-svh" : "h-[240vh]"}`} aria-label="Maxycell">
      <div className={`${reduced ? "relative" : "sticky top-0"} flex h-svh flex-col overflow-hidden bg-bg pt-[72px]`}>
        {/* Lithium-blue wash fades in over the sand canvas (opacity only: stays on the compositor) */}
        <motion.div aria-hidden style={reduced ? { opacity: 0 } : { opacity: tintOpacity }} className="absolute inset-0 bg-tint-blue" />
        {/* Headline lines sit behind the blister */}
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <h1 className="display text-center text-[clamp(3rem,12.5vw,11rem)] text-ink">
            <motion.span style={motionStyle({ x: lineA, opacity: lineOpacity })} initial={reduced ? false : { opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease: ease.out }} className="block">
              Küçük hücre.
            </motion.span>
            <motion.span style={motionStyle({ x: lineB, opacity: lineOpacity })} initial={reduced ? false : { opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.12, ease: ease.out }} className="block text-blue">
              Büyük güç.
            </motion.span>
          </h1>
        </div>

        {/* The blister */}
        <motion.div style={motionStyle({ scale: packScale, rotate: packRotate, y: packY })} className="pointer-events-none absolute left-1/2 top-1/2 z-10 -ml-[min(11rem,18vw)] -mt-[min(14rem,22vw)] w-[min(22rem,36vw)] min-w-[8.5rem]">
          <motion.div initial={reduced ? false : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1, delay: 0.25, ease: ease.out }} className="relative aspect-[3/4] drop-shadow-[0_34px_36px_rgba(12,16,24,0.2)]">
            <Image src="/products/cr2032/front-cut-lg.webp" alt="Maxycell CR2032 lityum düğme pil, 6'lı blister" fill priority sizes="(max-width: 768px) 36vw, 22rem" className="object-contain" />
          </motion.div>
        </motion.div>

        <div className="container-x relative z-20 mt-auto flex flex-col gap-6 pb-8 sm:pb-10 md:flex-row md:items-end md:justify-between">
          <motion.div initial={reduced ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: duration.slow, delay: 0.5, ease: ease.out }} className="max-w-md">
            <p className="text-base leading-relaxed text-ink-2 sm:text-lg">On sekiz model, üç kimya, tek standart. Cıvasız, çocuk güvenlikli, on yıl dayanıklı.</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href="/urunler" className="btn btn-primary btn-pulse !px-7">Koleksiyonu Keşfet <ArrowRight size={18} /></Link>
              <Link href="#aileler" className="btn btn-ghost !px-6">Aileleri gör</Link>
            </div>
          </motion.div>

          <motion.div style={motionStyle({ opacity: captionOpacity, y: captionY })} className="hidden text-right md:block">
            <p className="label-mono">Lityum · 3V · 6&apos;lı</p>
            <p className="display mt-1 text-5xl text-ink">CR2032</p>
          </motion.div>
        </div>

        {/* Scroll hint + progress rail */}
        {!reduced && (
          <>
            <motion.p style={{ opacity: hintOpacity }} className="label-mono absolute bottom-3 left-1/2 z-20 -translate-x-1/2">Kaydırın</motion.p>
            <div className="absolute right-4 top-1/2 z-20 hidden h-24 w-px -translate-y-1/2 overflow-hidden bg-ink/10 sm:block" aria-hidden>
              <motion.div style={{ scaleY: railScale }} className="h-full w-full origin-top bg-ink" />
            </div>
          </>
        )}
      </div>
    </section>
  );
}
