"use client";
import { useEffect, useRef } from "react";
import { animate, motion, useInView } from "motion/react";
import { ease } from "@/lib/motion";
import { DISPATCH_SHORT } from "@/lib/shipping";
import { usePrefersReducedMotion } from "@/lib/usePrefersReducedMotion";

// No figure here is a claim the site cannot back: shelf life matches the FAQ (lithium 10, alkaline 5 years), the
// withdrawal period is the legal 14 days, and the mercury / cadmium tile is out until the supplier's test report is in.
// The model figure is counted from the catalogue (countModels) by the page, so it follows the range.
const figures = (models: number) => [
  { value: 10, suffix: " yıl", label: "Lityum raf ömrü", text: "Lityum CR serisinde 10 yıla, alkalin serilerde 5 yıla kadar." },
  { value: 14, suffix: " gün", label: "Cayma hakkı", text: "Koşullar İade ve İptal sayfasında." },
  { value: models, suffix: "", label: "Model", text: "Üç kimya ailesi, cihazınıza tam uyum." },
  { value: 81, suffix: " il", label: "Adrese teslim", text: `Kapıda ödeme seçeneği. ${DISPATCH_SHORT}.` },
];

/**
 * The server HTML carries the final number (no JavaScript, crawlers and reduced motion all see it); in the browser
 * the text is rewritten in place from 0 when it scrolls into view. No React state, so nothing can mismatch on hydration.
 */
function Counter({ to, suffix = "" }: { to: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-10% 0px" });
  const reduced = usePrefersReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || !inView || reduced) return;
    const show = (n: number) => {
      el.textContent = `${Math.round(n)}${suffix}`;
    };
    show(0);
    const c = animate(0, to, { duration: 1.4, ease: ease.out, onUpdate: show });
    return () => {
      c.stop();
      show(to);
    };
  }, [inView, to, reduced, suffix]);
  return <span ref={ref} className="tabular-nums">{to}{suffix}</span>;
}

/** Scene 5. Four figures; a hairline draws above each as it enters. */
export function Stats({ models }: { models: number }) {
  const stats = figures(models);
  return (
    <section className="pb-28 sm:pb-40" aria-label="Rakamlarla Maxycell">
      <div className="container-x grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s, i) => (
          <div key={s.label}>
            <motion.div initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true, margin: "-10% 0px" }} transition={{ duration: 0.9, delay: i * 0.08, ease: ease.out }} className="h-px origin-left bg-ink" />
            <p className="display mt-6 text-6xl text-ink"><Counter to={s.value} suffix={s.suffix} /></p>
            <p className="label-mono mt-3">{s.label}</p>
            <p className="mt-3 max-w-[16rem] text-sm leading-relaxed text-ink-2">{s.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
