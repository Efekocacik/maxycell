"use client";
import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { motion, useScroll, useTransform, useReducedMotion } from "motion/react";
import { ArrowRight, Sparkles } from "lucide-react";
import { GlassCard } from "./GlassCard";

const headline = ["Gücün", "en", "zarif", "hali."];

const container = { hidden: {}, show: { transition: { staggerChildren: 0.09, delayChildren: 0.15 } } };
const word = {
  hidden: { y: "110%", opacity: 0, rotate: 2 },
  show: { y: "0%", opacity: 1, rotate: 0, transition: { duration: 1, ease: [0.16, 1, 0.3, 1] as const } },
};
const fade = (delay = 0) => ({
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: 0.9, delay, ease: [0.16, 1, 0.3, 1] as const } },
});

export function LuxeHero() {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const yVisual = useTransform(scrollYProgress, [0, 1], [0, reduced ? 0 : 140]);
  const yCopy = useTransform(scrollYProgress, [0, 1], [0, reduced ? 0 : 60]);
  const fadeOut = useTransform(scrollYProgress, [0, 0.8], [1, 0.2]);

  return (
    <section ref={ref} className="relative overflow-hidden">
      <div className="container-x relative grid min-h-[calc(100svh-72px)] items-center gap-12 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:py-24">
        <motion.div style={{ y: yCopy, opacity: fadeOut }} variants={container} initial="hidden" animate="show" className="relative z-10">
          <motion.p variants={fade()} className="eyebrow flex items-center gap-3">
            <span className="hairline-gold w-10" /> Maxycell · New York · Est. for the few
          </motion.p>

          <h1 className="serif mt-7 text-[3.6rem] font-medium leading-[0.95] tracking-[-0.02em] text-white sm:text-7xl lg:text-[6.2rem]">
            {headline.map((w, i) => (
              <span key={w} className="inline-block overflow-hidden pb-2 pr-[0.22em] align-top">
                <motion.span variants={word} className={`inline-block ${i === 2 ? "text-gold italic" : ""}`}>
                  {w}
                </motion.span>
              </span>
            ))}
          </h1>

          <motion.p variants={fade(0.5)} className="mt-7 max-w-xl text-base leading-relaxed text-white/65 sm:text-lg">
            On sekiz model, üç kimya, tek standart. Saatinizden araç anahtarınıza kadar her hücreye
            New York mühendisliğini ve çocuk güvenlikli, cıvasız bir vicdanı taşıyoruz. Azlık değil,
            seçicilik.
          </motion.p>

          <motion.div variants={fade(0.7)} className="mt-9 flex flex-wrap items-center gap-3">
            <Link href="#koleksiyon" className="btn btn-primary !py-4 !px-7">
              Koleksiyonu Keşfet <ArrowRight size={18} />
            </Link>
            <Link href="#prive" className="btn btn-glass !py-4 !px-7">
              <Sparkles size={16} className="text-gold-2" /> Privé&apos;ye Katıl
            </Link>
          </motion.div>

          <motion.ul variants={fade(0.9)} className="mt-12 flex flex-wrap gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-white/60">
            {["Kapıda ödeme", "Aynı gün kargo", "14 gün iade", "CE · RoHS"].map((t) => (
              <li key={t} className="glass-pill px-3.5 py-1.5">{t}</li>
            ))}
          </motion.ul>
        </motion.div>

        {/* Vitrine */}
        <motion.div style={{ y: yVisual }} className="relative mx-auto w-full max-w-[32rem] [perspective:1400px]">
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 1.3, delay: 0.4, ease: [0.16, 1, 0.3, 1] }}
          >
            <GlassCard tilt className="luxe-ring p-3 sm:p-4">
              <div className="relative aspect-[1.45/1] overflow-hidden rounded-[1.25rem]">
                <Image src="/showcase/cr2032.webp" alt="Maxycell CR2032 lityum düğme pil, 6'lı blister" fill priority sizes="(max-width: 1024px) 90vw, 40vw" className="object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-night/70 via-transparent to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between">
                  <div>
                    <p className="eyebrow !text-white/60">Lityum · 3V</p>
                    <p className="serif mt-1 text-3xl text-white">CR2032</p>
                  </div>
                  <span className="glass-pill px-3 py-1.5 text-xs font-mono text-white/80">6&apos;lı · 220 mAh</span>
                </div>
              </div>
            </GlassCard>
          </motion.div>

          <motion.div
            className="absolute -left-6 top-10 hidden sm:block"
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 1.1, duration: 0.9 }}
          >
            <motion.div animate={reduced ? undefined : { y: [0, -10, 0] }} transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}>
              <GlassCard soft className="!rounded-2xl px-4 py-3">
                <p className="eyebrow !text-white/55">Raf ömrü</p>
                <p className="serif text-2xl text-white">10 yıl</p>
              </GlassCard>
            </motion.div>
          </motion.div>

          <motion.div
            className="absolute -right-4 bottom-8 hidden sm:block"
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 1.3, duration: 0.9 }}
          >
            <motion.div animate={reduced ? undefined : { y: [0, 12, 0] }} transition={{ duration: 6, repeat: Infinity, ease: "easeInOut", delay: 0.6 }}>
              <GlassCard soft className="!rounded-2xl px-4 py-3">
                <p className="eyebrow !text-white/55">Formül</p>
                <p className="serif text-2xl text-white">%0 cıva</p>
              </GlassCard>
            </motion.div>
          </motion.div>
        </motion.div>
      </div>

      <div className="hairline-gold mx-auto w-[min(90%,64rem)]" />
      <div className="relative -mt-3 flex justify-center">
        <motion.a
          href="#koleksiyon"
          aria-label="Koleksiyona kaydır"
          className="grid h-6 w-6 place-items-center rounded-full border border-white/15 bg-night text-white/60"
          animate={reduced ? undefined : { y: [0, 4, 0] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
        >
          <span className="block h-1.5 w-1.5 rotate-45 border-b border-r border-current" />
        </motion.a>
      </div>
    </section>
  );
}
