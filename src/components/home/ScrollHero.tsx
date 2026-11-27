"use client";
import Image from "next/image";
import Link from "next/link";
import { useLayoutEffect, useRef } from "react";
import { motion, useMotionTemplate, useMotionValueEvent, useScroll, useTransform, type MotionValue } from "motion/react";
import { usePrefersReducedMotion } from "@/lib/usePrefersReducedMotion";
import { ArrowRight } from "lucide-react";
import { DeliveryTruck } from "@/components/DeliveryTruck";
import { duration, ease } from "@/lib/motion";
import { useIntroPending } from "@/lib/useIntro";
import { DISPATCH_NOTE } from "@/lib/shipping";

/** Scroll progress at which the light curtain has reached the header: the header switches to its dark-on-light colours here. */
const TONE_AT = 0.43;

interface Entrance {
  waiting: boolean;
  reduced: boolean | null;
}
interface Lines {
  lineA: MotionValue<string>;
  lineB: MotionValue<string>;
  lineOpacity: MotionValue<number>;
}

/**
 * The two headline lines. Rendered once per layer (dark and light) with the same motion values, so the two copies
 * always sit on exactly the same pixels and the colour flips precisely where the light curtain's edge passes.
 */
function Headline({ tone, real, lines, entrance }: { tone: "dark" | "light"; real: boolean; lines?: Lines; entrance: Entrance }) {
  const { waiting, reduced } = entrance;
  const Tag = real ? "h1" : "div";
  const style = (x: MotionValue<string> | undefined) => (reduced || !lines || !x ? undefined : { x, opacity: lines.lineOpacity });
  const hide = { opacity: 0, y: 40 };
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center">
      <Tag className={`display text-center text-[clamp(3rem,12.5vw,11rem)] ${tone === "dark" ? "text-white" : "text-ink"}`} {...(real ? {} : { "aria-hidden": true })}>
        <motion.span style={style(lines?.lineA)} initial={reduced ? false : hide} animate={waiting ? hide : { opacity: 1, y: 0 }} transition={{ duration: 0.9, ease: ease.out }} className="block">
          Küçük hücre.
        </motion.span>
        <motion.span style={style(lines?.lineB)} initial={reduced ? false : hide} animate={waiting ? hide : { opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.12, ease: ease.out }} className={`block ${tone === "dark" ? "text-[#5aa2ff]" : "text-blue"}`}>
          Büyük güç.
        </motion.span>
      </Tag>
    </div>
  );
}

/**
 * The bottom-left block: copy and buttons. Three copies share one layout: the dark and light layers carry the
 * paragraph in their own colour (buttons invisible, only to keep the layout identical); the top "controls" copy
 * carries the real buttons (invisible paragraph). Buttons therefore exist once for keyboard and screen-reader
 * users and look right on either background (primary blue, white glass).
 */
function HeroBottom({ mode, entrance, models }: { mode: "dark" | "light" | "controls" | "static"; entrance: Entrance; models: number }) {
  const { waiting, reduced } = entrance;
  const hide = { opacity: 0, y: 16 };
  const live = mode === "controls" || mode === "static";
  const copyClass = mode === "dark" ? "text-white/75" : mode === "light" || mode === "static" ? "text-ink-2" : "invisible";
  return (
    <div className={`container-x absolute inset-x-0 bottom-0 flex flex-col gap-6 pb-8 sm:pb-10 md:flex-row md:items-end md:justify-between ${mode === "controls" ? "z-30" : ""}`}>
      <motion.div initial={reduced ? false : hide} animate={waiting ? hide : { opacity: 1, y: 0 }} transition={{ duration: duration.slow, delay: 0.5, ease: ease.out }} className="max-w-md">
        <p className={`text-base leading-relaxed sm:text-lg ${copyClass}`} {...(mode === "dark" || mode === "static" ? {} : { "aria-hidden": true })}>
          {models} model, üç kimya, tek standart. Çocuk güvenlikli blister, uzun raf ömrü.
        </p>
        <div className={`mt-5 flex flex-wrap gap-3 ${live ? "" : "invisible"}`} {...(live ? {} : { "aria-hidden": true })}>
          <Link href="/urunler" tabIndex={live ? undefined : -1} className="btn btn-primary btn-pulse !px-7">Koleksiyonu Keşfet <ArrowRight size={18} /></Link>
          <Link href="#aileler" tabIndex={live ? undefined : -1} className="btn btn-glass !px-6">Aileleri gör</Link>
        </div>
      </motion.div>
    </div>
  );
}

/**
 * Scene 1. A 240vh runway with a pinned stage. It opens dark: white headline, the blister lit from behind.
 * Scrolling raises a light curtain from the bottom edge (an arch, so the line of change curves across the
 * words); the headline slides apart, the blister grows out from between its lines and the canvas washes
 * to lithium blue. Dark to light is two layers and a clip-path, not a colour tween, so no text ever passes
 * through a low-contrast mid-grey. Everything else is a transform or opacity on one progress value.
 * The header follows through html[data-tone]. `models` is counted from the catalogue by the page (countListedModels),
 * never typed into the copy.
 */
export function ScrollHero({ models }: { models: number }) {
  const ref = useRef<HTMLElement>(null);
  const reduced = usePrefersReducedMotion();
  // The opening animation covers the page on a first visit; the hero's own entrance waits until it is gone.
  const waiting = useIntroPending();
  const entrance: Entrance = { waiting, reduced };
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end end"] });

  const rise = useTransform(p, [0.08, 0.62], [0, 150]);
  const clip = useMotionTemplate`ellipse(140% ${rise}% at 50% 100%)`;
  // Until the curtain starts to rise the light layer has nothing to show: keep it out of painting (and out of contrast checks).
  const lightVisibility = useTransform(p, (v) => (v < 0.075 ? "hidden" : "visible"));
  const washOpacity = useTransform(p, [0.35, 0.9], [0, 1]);
  const glow = useTransform(p, [0, 0.32], [1, 0]);
  const lines: Lines = {
    lineA: useTransform(p, [0, 0.75], ["0%", "-34%"]),
    lineB: useTransform(p, [0, 0.75], ["0%", "34%"]),
    lineOpacity: useTransform(p, [0.45, 0.9], [1, 0.08]),
  };
  const packScale = useTransform(p, [0, 0.85], [0.8, 1.22]);
  const packRotate = useTransform(p, [0, 0.85], [-9, 0]);
  const packY = useTransform(p, [0, 1], ["8%", "-6%"]);
  const captionOpacity = useTransform(p, [0.55, 0.85], [0, 1]);
  const captionY = useTransform(p, [0.55, 0.85], [24, 0]);
  const hintOpacity = useTransform(p, [0, 0.12], [1, 0]);
  const deliveryOpacity = useTransform(p, [0.04, 0.3], [1, 0]);
  const railScale = useTransform(p, [0, 1], [0, 1]);

  // Header colours: dark page until the curtain reaches the header. data-tone is set before first paint by the boot script.
  const setTone = (value: number) => {
    document.documentElement.dataset.tone = value > TONE_AT ? "light" : "dark";
  };
  useLayoutEffect(() => {
    if (reduced) document.documentElement.dataset.tone = "light";
    else setTone(p.get());
    return () => {
      delete document.documentElement.dataset.tone;
    };
  }, [reduced, p]);
  useMotionValueEvent(p, "change", (value) => {
    if (!reduced) setTone(value);
  });

  const motionStyle = (style: Record<string, unknown>) => (reduced ? undefined : style);

  return (
    <section ref={ref} className={`relative ${reduced ? "min-h-svh" : "h-[240vh]"}`} aria-label="Maxycell">
      <div className={`${reduced ? "relative bg-bg" : "sticky top-0 bg-navy"} flex h-svh flex-col overflow-hidden pt-[72px]`}>
        {reduced ? (
          <>
            <div aria-hidden className="absolute inset-0 bg-tint-blue" />
            <Headline tone="light" real entrance={entrance} />
            <HeroBottom mode="static" entrance={entrance} models={models} />
          </>
        ) : (
          <>
            {/* Layer 1: the dark opening */}
            <div className="absolute inset-0">
              <motion.div aria-hidden style={{ opacity: glow }} className="pointer-events-none absolute left-1/2 top-1/2 h-[min(80vmin,46rem)] w-[min(80vmin,46rem)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(60,130,255,0.3),rgba(60,130,255,0.08)_55%,transparent)]" />
              <Headline tone="dark" real lines={lines} entrance={entrance} />
              <HeroBottom mode="dark" entrance={entrance} models={models} />
            </div>
            {/* Layer 2: the light page, uncovered by the rising curtain. Inert: only layer 3 is ever clicked. */}
            <motion.div aria-hidden inert data-testid="hero-light" style={{ clipPath: clip, visibility: lightVisibility }} className="pointer-events-none absolute inset-0 bg-bg">
              <motion.div data-testid="hero-wash" style={{ opacity: washOpacity }} className="absolute inset-0 bg-tint-blue" />
              <Headline tone="light" real={false} lines={lines} entrance={entrance} />
              <HeroBottom mode="light" entrance={entrance} models={models} />
            </motion.div>
          </>
        )}

        {/* The blister, above both layers */}
        <motion.div style={motionStyle({ scale: packScale, rotate: packRotate, y: packY })} className="pointer-events-none absolute left-1/2 top-1/2 z-10 -ml-[min(11rem,18vw)] -mt-[min(14rem,22vw)] w-[min(22rem,36vw)] min-w-[8.5rem]">
          <motion.div initial={reduced ? false : { opacity: 0, scale: 0.9 }} animate={waiting ? { opacity: 0, scale: 0.9 } : { opacity: 1, scale: 1 }} transition={{ duration: 1, delay: 0.25, ease: ease.out }} className="relative aspect-[3/4] drop-shadow-[0_34px_36px_rgba(12,16,24,0.2)]">
            <Image src="/products/cr2032/front-cut-lg.webp" alt="Maxycell CR2032 lityum düğme pil, 6'lı blister" fill priority sizes="(max-width: 768px) 36vw, 22rem" className="object-contain" />
          </motion.div>
        </motion.div>

        {/* Layer 3: the real buttons and the late caption */}
        {!reduced && <HeroBottom mode="controls" entrance={entrance} models={models} />}
        <div className="container-x pointer-events-none absolute inset-x-0 bottom-0 z-20 hidden pb-8 sm:pb-10 md:flex md:justify-end">
          <motion.div style={motionStyle({ opacity: captionOpacity, y: captionY })} className="text-right">
            <p className="label-mono">Lityum · 3V · 6&apos;lı</p>
            <p className="display mt-1 text-5xl text-ink">CR2032</p>
          </motion.div>
        </div>

        {/* Delivery promise: the truck drives in once the hero has arrived and leaves as the page turns white.
            A card on large screens, a pill under the header on phones. White surfaces read on the dark and the light page. */}
        <div className="pointer-events-none absolute inset-x-0 top-[84px] z-30 flex justify-center md:hidden">
          <motion.div
            style={motionStyle({ opacity: deliveryOpacity })}
            initial={reduced ? false : { opacity: 0, x: -60 }}
            animate={waiting ? { opacity: 0, x: -60 } : { opacity: 1, x: 0 }}
            transition={{ duration: 0.9, delay: 0.7, ease: ease.out }}
            className="flex items-center gap-2 rounded-full bg-white py-1.5 pl-2 pr-4 text-ink shadow-[0_10px_30px_-12px_rgba(0,0,0,0.6)]"
            data-testid="delivery-pill"
          >
            <DeliveryTruck className="h-7 w-12" />
            <span className="text-sm font-semibold">Ertesi gün kargoda</span>
          </motion.div>
        </div>
        <div className="container-x pointer-events-none absolute inset-x-0 bottom-0 z-30 hidden pb-8 sm:pb-10 md:flex md:justify-end">
          <motion.div
            style={motionStyle({ opacity: deliveryOpacity })}
            initial={reduced ? false : { opacity: 0, x: 140 }}
            animate={waiting ? { opacity: 0, x: 140 } : { opacity: 1, x: 0 }}
            transition={{ duration: 1, delay: 0.8, ease: ease.out }}
            className="flex items-center gap-4 rounded-2xl bg-white p-4 pr-6 text-ink shadow-[0_24px_50px_-20px_rgba(0,0,0,0.65)]"
            data-testid="delivery-card"
          >
            <DeliveryTruck className="h-14 w-24 shrink-0" />
            <div>
              <p className="label-mono">Hızlı teslimat</p>
              <p className="mt-0.5 text-xl font-semibold tracking-tight">Ertesi gün kargoda</p>
              <p className="mt-0.5 max-w-[16rem] text-xs text-ink-2">{DISPATCH_NOTE}</p>
            </div>
          </motion.div>
        </div>

        {/* Scroll hint + progress rail: white with difference blending, so they read on the dark and the light page */}
        {!reduced && (
          <>
            <motion.p style={{ opacity: hintOpacity }} className="label-mono absolute bottom-3 left-1/2 z-20 -translate-x-1/2 !text-white/70">Kaydırın</motion.p>
            <div className="absolute right-4 top-1/2 z-20 hidden h-24 w-px -translate-y-1/2 overflow-hidden bg-white/30 mix-blend-difference sm:block" aria-hidden>
              <motion.div style={{ scaleY: railScale }} className="h-full w-full origin-top bg-white" />
            </div>
          </>
        )}
      </div>
    </section>
  );
}
