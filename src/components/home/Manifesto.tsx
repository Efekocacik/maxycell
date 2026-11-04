"use client";
import { useRef } from "react";
import { motion, useScroll, useTransform, type MotionValue } from "motion/react";
import { usePrefersReducedMotion } from "@/lib/usePrefersReducedMotion";

const TEXT = "Her hücre bir söz verir: çocuk güvenlikli ambalajda, uzun raf ömrü boyunca aynı gerilimde. Küçük olan, güvenilir olmak zorundadır.";

function Word({ word, i, n, p }: { word: string; i: number; n: number; p: MotionValue<number> }) {
  const start = (i / n) * 0.75;
  // Words travel from muted grey to ink; both ends stay above the 3:1 large-text contrast limit (an opacity fade would not).
  const color = useTransform(p, [start, start + 0.12], ["#7f8696", "#0c1018"]);
  return <motion.span style={{ color }} className="inline-block pr-[0.28em]">{word}</motion.span>;
}

/** Scene 4. A single statement whose words light up one by one as the paragraph crosses the screen. */
export function Manifesto() {
  const ref = useRef<HTMLParagraphElement>(null);
  const reduced = usePrefersReducedMotion();
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start 0.85", "end 0.45"] });
  const words = TEXT.split(" ");
  return (
    <section className="py-32 sm:py-44" aria-label="Manifesto">
      <div className="container-x">
        <p className="label-mono mb-8">Maxycell sözü</p>
        <p ref={ref} className="display max-w-5xl text-[clamp(2rem,5.4vw,4.75rem)] !leading-[1.05]">
          {reduced ? TEXT : words.map((w, i) => <Word key={i} word={w} i={i} n={words.length} p={p} />)}
        </p>
      </div>
    </section>
  );
}
