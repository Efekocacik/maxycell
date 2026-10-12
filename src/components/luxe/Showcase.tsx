"use client";
import { motion } from "motion/react";
import { MousePointer2 } from "lucide-react";
import { WorksWheel, type WorksWheelItem } from "@/components/ui/works-wheel";

/** High-end product showcase: the works wheel, loaded with the showcase plates. */
export function Showcase({ items }: { items: WorksWheelItem[] }) {
  return (
    <section id="koleksiyon" className="relative py-20 sm:py-28" aria-labelledby="koleksiyon-baslik">
      <div className="container-x">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-10% 0px" }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
        >
          <div>
            <p className="eyebrow">Vitrin</p>
            <h2 id="koleksiyon-baslik" className="serif mt-3 text-4xl font-medium text-white sm:text-6xl">
              Koleksiyon <span className="text-gold italic">&rsquo;26</span>
            </h2>
            <p className="mt-3 max-w-xl text-white/60">Dokuz seçkin model. Çarkı çevirin, öne geleni inceleyin.</p>
          </div>
          <p className="hidden items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-white/45 sm:flex">
            <MousePointer2 size={14} /> kaydır · sürükle · ok tuşları
          </p>
        </motion.div>
      </div>

      <div className="relative mt-8 h-[72svh] max-h-[50rem] min-h-[26rem]">
        <WorksWheel
          items={items}
          label="Koleksiyon '26"
          action="İncele"
          className="h-full bg-transparent text-white [&_ol]:text-white/50 [&_ol_button]:tracking-wide [&_.bg-muted]:bg-white/5 [&_.serif]:font-serif"
        />
      </div>
    </section>
  );
}
