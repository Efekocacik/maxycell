"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView } from "motion/react";
import { GlassCard } from "./GlassCard";

const chapters = [
  {
    n: "01",
    kicker: "Tasarım · New York",
    title: "Blister'dan hücreye, her milimetre bilinçli.",
    text:
      "Ambalaj bir kılıf değil, bir sözleşmedir. Her göz tek tek kesilir, kalan piller korumalı kalır; sırt etiketindeki QR kod cihazınızın hangi kodu istediğini bir dokunuşta söyler.",
    image: "/story/cells.webp",
    alt: "CR2032 lityum hücrelerin yakın plan görünümü",
  },
  {
    n: "02",
    kicker: "Mühendislik · Kararlı voltaj",
    title: "Soğukta da, yılın onuncu yılında da aynı gerilim.",
    text:
      "Lityum serimiz −30 °C'de kaybetmez, çekmecede on yıl bekler. Alkalin serimiz sızdırmaz çelik gövdesiyle saatinizin içini korur. Hassas elektronikte 'yaklaşık' diye bir değer yoktur.",
    image: "/story/coin.webp",
    alt: "CR2450 lityum düğme pil yüzeyi",
  },
  {
    n: "03",
    kicker: "Güven · Cıvasız, çocuk güvenlikli",
    title: "Güç, vicdanla birlikte gelir.",
    text:
      "Yüzde sıfır cıva, yüzde sıfır kadmiyum, CE ve RoHS. Çocuk güvenlikli blister ve açık uyarılar: lüks, en küçük kullanıcıyı da düşünmektir.",
    image: "/story/grid.webp",
    alt: "AG13 alkalin düğme pillerin blister içindeki dizilişi",
  },
];

function Chapter({ index, onEnter, chapter }: { index: number; onEnter: (i: number) => void; chapter: (typeof chapters)[number] }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-45% 0px -45% 0px" });
  // Report after commit, never during render (React forbids updating a parent mid-render).
  useEffect(() => {
    if (inView) onEnter(index);
  }, [inView, index, onEnter]);
  return (
    <motion.article
      ref={ref}
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-15% 0px" }}
      transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
      className="min-h-[60svh] flex flex-col justify-center py-10"
    >
      <p className="font-mono text-xs tracking-[0.3em] text-gold-2/80">{chapter.n}</p>
      <p className="eyebrow mt-2 !text-white/55">{chapter.kicker}</p>
      <h3 className="serif mt-4 text-3xl font-medium leading-tight text-white sm:text-5xl">{chapter.title}</h3>
      <p className="mt-5 max-w-lg text-base leading-relaxed text-white/65 sm:text-lg">{chapter.text}</p>
      <div className="relative mt-8 aspect-[4/3] overflow-hidden rounded-2xl lg:hidden">
        <Image src={chapter.image} alt={chapter.alt} fill sizes="100vw" className="object-cover" />
      </div>
    </motion.article>
  );
}

/** Storytelling: sticky image plate on the left, chapters scrolling on the right. */
export function Story() {
  const [active, setActive] = useState(0);
  const current = chapters[active];
  return (
    <section className="relative py-10 sm:py-20" aria-label="Marka hikayesi">
      <div className="container-x grid gap-10 lg:grid-cols-[1fr_1fr] lg:gap-20">
        <div className="hidden lg:block">
          <div className="sticky top-28">
            <GlassCard className="p-3">
              <div className="relative aspect-[4/5] overflow-hidden rounded-[1.25rem]">
                <AnimatePresence mode="sync" initial={false}>
                  <motion.div
                    key={current.image}
                    className="absolute inset-0"
                    initial={{ opacity: 0, scale: 1.06 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <Image src={current.image} alt={current.alt} fill sizes="45vw" className="object-cover" />
                  </motion.div>
                </AnimatePresence>
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-night/80 to-transparent p-5">
                  <span className="font-mono text-xs tracking-[0.3em] text-gold-2">{current.n} / 03</span>
                  <span className="eyebrow !text-white/70">{current.kicker}</span>
                </div>
              </div>
            </GlassCard>
          </div>
        </div>
        <div>
          {chapters.map((c, i) => (
            <Chapter key={c.n} index={i} chapter={c} onEnter={setActive} />
          ))}
        </div>
      </div>
    </section>
  );
}
