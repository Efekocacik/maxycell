"use client";
import { useEffect, useRef, useState } from "react";
import { animate, motion, useInView, useReducedMotion } from "motion/react";
import { ease } from "@/lib/motion";

const stats = [
  { value: 10, suffix: " yıl", label: "Raf ömrü", text: "Lityum serisinde düşük kendi kendine deşarj." },
  { value: 0, prefix: "%", label: "Cıva · kadmiyum", text: "Çevre ve çocuk güvenliği için temiz formül." },
  { value: 18, suffix: "", label: "Model", text: "Üç kimya ailesi, cihazınıza tam uyum." },
  { value: 81, suffix: " il", label: "Adrese teslim", text: "Kapıda ödeme, ertesi gün kargo." },
];

function Counter({ to, prefix = "", suffix = "" }: { to: number; prefix?: string; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-10% 0px" });
  const reduced = useReducedMotion();
  const [v, setV] = useState(reduced ? to : 0);
  useEffect(() => {
    if (!inView || reduced) return;
    const c = animate(0, to, { duration: 1.4, ease: ease.out, onUpdate: (n) => setV(Math.round(n)) });
    return () => c.stop();
  }, [inView, to, reduced]);
  return <span ref={ref} className="tabular-nums">{prefix}{v}{suffix}</span>;
}

/** Scene 5. Four figures; a hairline draws above each as it enters. */
export function Stats() {
  return (
    <section className="pb-28 sm:pb-40" aria-label="Rakamlarla Maxycell">
      <div className="container-x grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s, i) => (
          <div key={s.label}>
            <motion.div initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true, margin: "-10% 0px" }} transition={{ duration: 0.9, delay: i * 0.08, ease: ease.out }} className="h-px origin-left bg-ink" />
            <p className="display mt-6 text-6xl text-ink"><Counter to={s.value} prefix={s.prefix} suffix={s.suffix} /></p>
            <p className="label-mono mt-3">{s.label}</p>
            <p className="mt-3 max-w-[16rem] text-sm leading-relaxed text-ink-2">{s.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
