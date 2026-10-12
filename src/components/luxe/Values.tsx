"use client";
import { useEffect, useRef, useState } from "react";
import { animate, motion, useInView, useReducedMotion } from "motion/react";
import { Gem, Leaf, ShieldCheck, Timer } from "lucide-react";
import { GlassCard } from "./GlassCard";

const values = [
  { Icon: Timer, value: 10, suffix: " yıl", label: "Raf ömrü", text: "Lityum serisinde düşük kendi kendine deşarj." },
  { Icon: Leaf, value: 0, prefix: "%", suffix: "", label: "Cıva · kadmiyum", text: "Çevre ve çocuk güvenliği için temiz formül." },
  { Icon: Gem, value: 18, suffix: "", label: "Seçkin model", text: "Üç kimya ailesi, cihazınıza tam uyum." },
  { Icon: ShieldCheck, value: 81, suffix: " il", label: "Adrese teslim", text: "Kapıda ödeme, aynı gün kargo." },
];

function Counter({ to, prefix = "", suffix = "" }: { to: number; prefix?: string; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-10% 0px" });
  const reduced = useReducedMotion();
  const [v, setV] = useState(reduced ? to : 0);
  useEffect(() => {
    if (!inView || reduced) return;
    const ctrl = animate(0, to, { duration: 1.6, ease: [0.16, 1, 0.3, 1], onUpdate: (n) => setV(Math.round(n)) });
    return () => ctrl.stop();
  }, [inView, to, reduced]);
  return (
    <span ref={ref} className="tabular-nums">
      {prefix}{v}{suffix}
    </span>
  );
}

/** Premium brand values as four glass tiles with animated figures. */
export function Values() {
  return (
    <section className="relative scroll-mt-20 py-24 sm:py-32" aria-labelledby="degerler">
      <div className="container-x">
        <div className="max-w-2xl">
          <p className="eyebrow">Değerler</p>
          <h2 id="degerler" className="serif mt-3 text-4xl font-medium text-white sm:text-6xl">
            Küçük hücre, <span className="text-gold italic">büyük</span> standart.
          </h2>
        </div>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {values.map(({ Icon, value, prefix, suffix, label, text }, i) => (
            <motion.div
              key={label}
              initial={{ opacity: 0, y: 28 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-10% 0px" }}
              transition={{ duration: 0.8, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
            >
              <GlassCard soft className="h-full p-6 !backdrop-blur-none">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/8 text-gold-2">
                  <Icon size={20} />
                </span>
                <p className="serif mt-6 text-5xl text-white">
                  <Counter to={value} prefix={prefix} suffix={suffix} />
                </p>
                <p className="eyebrow mt-2 !text-white/60">{label}</p>
                <p className="mt-3 text-sm leading-relaxed text-white/55">{text}</p>
              </GlassCard>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
