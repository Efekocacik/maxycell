"use client";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { motion, useMotionValueEvent, useScroll, useSpring, useTransform, type MotionValue } from "motion/react";
import { usePrefersReducedMotion } from "@/lib/usePrefersReducedMotion";
import { ArrowRight } from "lucide-react";
import { formatPrice } from "@/lib/format";

export interface FamilyChapter {
  slug: string;
  name: string;
  voltage: string;
  tagline: string;
  description: string;
  image: string;
  tint: string;
  count: number;
  from: number;
  models: { slug: string; model: string }[];
}

/** Opacity curve of chapter i over progress p: fades in at its slice start, out at its end (edges stay solid). */
function useSlice(p: MotionValue<number>, i: number, n: number) {
  const a = i / n;
  const b = (i + 1) / n;
  // A wide cross-fade: the next chapter is already arriving while the current one leaves, so no step feels abrupt.
  const w = 0.1;
  const inputs = [a, a + w, b - w, b];
  const opacity = useTransform(p, inputs, [i === 0 ? 1 : 0, 1, 1, i === n - 1 ? 1 : 0]);
  const y = useTransform(p, inputs, [i === 0 ? 0 : 36, 0, 0, i === n - 1 ? 0 : -36]);
  const rotate = useTransform(p, inputs, [i === 0 ? 0 : -7, 0, 0, i === n - 1 ? 0 : 7]);
  const scale = useTransform(p, inputs, [i === 0 ? 1 : 0.92, 1, 1, i === n - 1 ? 1 : 0.92]);
  const pointerEvents = useTransform(opacity, (o) => (o > 0.5 ? "auto" : "none"));
  return { opacity, y, rotate, scale, pointerEvents };
}

function ChapterText({ f, i, n, p }: { f: FamilyChapter; i: number; n: number; p: MotionValue<number> }) {
  const s = useSlice(p, i, n);
  return (
    <motion.div style={{ opacity: s.opacity, y: s.y, pointerEvents: s.pointerEvents }} className="col-start-1 row-start-1 will-change-[opacity,transform]">
      <p className="label-mono">{String(i + 1).padStart(2, "0")} — {String(n).padStart(2, "0")} · {f.voltage}</p>
      <h2 className="display mt-3 text-[clamp(2.2rem,7vw,6rem)] text-ink sm:mt-4">{f.name}</h2>
      <p className="mt-4 line-clamp-3 max-w-md text-base leading-relaxed text-ink-2 sm:mt-5 sm:line-clamp-none sm:text-lg">{f.description}</p>
      <ul className="mt-6 hidden max-w-md flex-wrap gap-2 md:flex" aria-label={`${f.name} modelleri`}>
        {f.models.map((m) => (
          <li key={m.slug}>
            <Link href={`/urunler/${m.slug}`} className="chip transition-colors hover:border-ink hover:text-ink">{m.model}</Link>
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-wrap items-center gap-4 sm:mt-8">
        <Link href={`/kategori/${f.slug}`} className="btn btn-night">{f.count} modeli gör <ArrowRight size={16} /></Link>
        <span className="text-sm text-muted">{formatPrice(f.from)}&apos;den başlayan</span>
      </div>
    </motion.div>
  );
}

function ChapterImage({ f, i, n, p }: { f: FamilyChapter; i: number; n: number; p: MotionValue<number> }) {
  const s = useSlice(p, i, n);
  return (
    <motion.div style={{ opacity: s.opacity, y: s.y, rotate: s.rotate, scale: s.scale, pointerEvents: s.pointerEvents }} className="col-start-1 row-start-1 flex items-center justify-center will-change-[opacity,transform]">
      <div className="relative aspect-[4/5] w-[min(21rem,62vw,34svh)] drop-shadow-[0_30px_34px_rgba(12,16,24,0.2)] md:w-[min(21rem,62vw)]">
        <Image src={f.image} alt={`${f.name} ambalajı`} fill sizes="(max-width: 1024px) 62vw, 21rem" className="object-contain" />
      </div>
    </motion.div>
  );
}

/**
 * Scene 2. One pinned stage, three chapters: the canvas colour, the headline and the product swap as you
 * scroll (lithium blue, alkaline red, special green). Reduced-motion readers get the chapters stacked.
 */
export function FamilyChapters({ families }: { families: FamilyChapter[] }) {
  const ref = useRef<HTMLElement>(null);
  const reduced = usePrefersReducedMotion();
  const n = families.length;
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  // Mouse wheels move the page in ~100px jumps; following the scroll through a spring turns those jumps into one
  // continuous glide (trackpads and touch were smooth already and stay just as responsive).
  const p = useSpring(scrollYProgress, { stiffness: 200, damping: 28, mass: 0.3, restDelta: 0.0005 });
  // Three solid tint layers; the 2nd and 3rd fade in over the previous one (opacity only, compositor-friendly).
  const secondOpacity = useTransform(p, [0.28, 0.4], [0, 1]);
  const thirdOpacity = useTransform(p, [0.62, 0.74], [0, 1]);
  const [active, setActive] = useState(0);
  useMotionValueEvent(p, "change", (v) => {
    const i = Math.min(n - 1, Math.max(0, Math.floor(v * n)));
    setActive((prev) => (prev === i ? prev : i));
  });

  if (reduced) {
    return (
      <section id="aileler" className="scroll-mt-20 py-20" aria-label="Pil aileleri">
        <div className="container-x space-y-16">
          {families.map((f, i) => (
            <div key={f.slug} className="grid items-center gap-8 rounded-3xl p-8 md:grid-cols-2" style={{ backgroundColor: f.tint }}>
              <div>
                <p className="label-mono">{String(i + 1).padStart(2, "0")} · {f.voltage}</p>
                <h2 className="display mt-3 text-5xl">{f.name}</h2>
                <p className="mt-4 text-ink-2">{f.description}</p>
                <Link href={`/kategori/${f.slug}`} className="btn btn-night mt-6">{f.count} modeli gör <ArrowRight size={16} /></Link>
              </div>
              <div className="relative mx-auto aspect-[4/5] w-60"><Image src={f.image} alt={`${f.name} ambalajı`} fill sizes="240px" className="object-contain" /></div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section ref={ref} id="aileler" className="relative h-[330vh] scroll-mt-0" aria-label="Pil aileleri">
      <div className="sticky top-0 flex h-svh items-center overflow-hidden pt-[72px]" style={{ backgroundColor: families[0].tint }}>
        <motion.div aria-hidden style={{ opacity: secondOpacity, backgroundColor: families[1].tint }} className="absolute inset-0 will-change-[opacity]" />
        <motion.div aria-hidden style={{ opacity: thirdOpacity, backgroundColor: families[2].tint }} className="absolute inset-0 will-change-[opacity]" />
        <div className="container-x relative grid items-center gap-6 md:grid-cols-[1.1fr_0.9fr] md:gap-12">
          <div className="order-2 grid md:order-1">
            {families.map((f, i) => <ChapterText key={f.slug} f={f} i={i} n={n} p={p} />)}
          </div>
          <div className="order-1 grid md:order-2">
            {families.map((f, i) => <ChapterImage key={f.slug} f={f} i={i} n={n} p={p} />)}
          </div>
        </div>

        {/* Chapter rail */}
        <ol className="absolute bottom-6 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2" aria-hidden>
          {families.map((f, i) => (
            <li key={f.slug} className={`h-1.5 rounded-full transition-all duration-500 ${i === active ? "w-10 bg-ink" : "w-3 bg-ink/20"}`} />
          ))}
        </ol>
      </div>
    </section>
  );
}
