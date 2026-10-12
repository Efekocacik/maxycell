"use client";
import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { motion, useScroll, useTransform, useReducedMotion } from "motion/react";
import { ArrowRight } from "lucide-react";
import { duration, ease } from "@/lib/motion";

const headline = ["Gücün", "en", "zarif", "hali."];

const container = { hidden: {}, show: { transition: { staggerChildren: 0.08, delayChildren: 0.1 } } };
const word = {
  hidden: { y: "105%", opacity: 0 },
  show: { y: "0%", opacity: 1, transition: { duration: 0.9, ease: ease.out } },
};
const fade = (delay = 0) => ({
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: duration.slow, delay, ease: ease.out } },
});

/** Hero: three things move on load (headline words, copy, product); one thing moves on scroll (the product). */
export function LuxeHero() {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [0, reduced ? 0 : 80]);
  const opacity = useTransform(scrollYProgress, [0, 0.9], [1, 0.3]);

  return (
    <section ref={ref} className="relative">
      <div className="container-x grid min-h-[calc(100svh-72px)] items-center gap-12 py-16 lg:grid-cols-[1.1fr_0.9fr] lg:py-24">
        <motion.div variants={container} initial="hidden" animate="show">
          <motion.p variants={fade()} className="eyebrow flex items-center gap-3">
            <span className="hairline-gold w-10" /> Maxycell · New York
          </motion.p>

          <h1 className="mt-7 text-[3.4rem] leading-[0.96] text-white sm:text-7xl lg:text-[6rem]">
            {headline.map((w, i) => (
              <span key={w} className="inline-block overflow-hidden pb-2 pr-[0.22em] align-top">
                <motion.span variants={word} className={`inline-block ${i === 2 ? "italic text-gold" : ""}`}>
                  {w}
                </motion.span>
              </span>
            ))}
          </h1>

          <motion.p variants={fade(0.35)} className="mt-7 max-w-xl text-base leading-relaxed text-ink-2 sm:text-lg">
            On sekiz model, üç kimya, tek standart. Saatinizden araç anahtarınıza her hücreye New York mühendisliği, cıvasız formül ve çocuk güvenlikli ambalaj.
          </motion.p>

          <motion.div variants={fade(0.5)} className="mt-9 flex flex-wrap items-center gap-3">
            <Link href="#koleksiyon" className="btn btn-primary btn-pulse !px-7 !py-4">
              Koleksiyonu Keşfet <ArrowRight size={18} />
            </Link>
            <Link href="#prive" className="btn btn-ghost !px-7 !py-4">Privé&apos;ye Katıl</Link>
          </motion.div>

          <motion.p variants={fade(0.65)} className="mt-10 font-mono text-xs uppercase tracking-[0.18em] text-muted">
            10 yıl raf ömrü · %0 cıva · CE · Kapıda ödeme
          </motion.p>
        </motion.div>

        <motion.div style={{ y, opacity }} className="mx-auto w-full max-w-[30rem]">
          <motion.div
            initial={{ opacity: 0, y: 32, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 1.1, delay: 0.25, ease: ease.out }}
            className="glass-flat p-3"
          >
            <div className="relative aspect-[1.45/1] overflow-hidden rounded-[1.1rem]">
              <Image src="/showcase/cr2032.webp" alt="Maxycell CR2032 lityum düğme pil, 6'lı blister" fill priority sizes="(max-width: 1024px) 90vw, 40vw" className="object-cover" />
            </div>
            <div className="flex items-end justify-between px-2 pb-1 pt-4">
              <div>
                <p className="label-mono">Lityum · 3V</p>
                <p className="serif mt-1 text-3xl text-white">CR2032</p>
              </div>
              <p className="font-mono text-xs text-muted">6&apos;lı · 220 mAh</p>
            </div>
          </motion.div>
        </motion.div>
      </div>
      <div className="hairline-gold mx-auto w-[min(90%,64rem)]" />
    </section>
  );
}
