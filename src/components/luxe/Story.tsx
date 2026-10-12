"use client";
import Image from "next/image";
import { motion } from "motion/react";

const chapters = [
  {
    n: "01",
    kicker: "Tasarım · New York",
    title: "Her milimetre bilinçli.",
    text: "Her göz tek tek kesilir, kalan piller korumalı kalır. Sırt etiketindeki QR kod cihazınızın hangi kodu istediğini tek dokunuşta söyler.",
    image: "/products/cr2032/front-sm.webp",
    alt: "Maxycell CR2032 blister",
  },
  {
    n: "02",
    kicker: "Mühendislik · Kararlı voltaj",
    title: "Soğukta da, onuncu yılda da aynı gerilim.",
    text: "Lityum seri −30 °C'de kaybetmez, çekmecede on yıl bekler. Alkalin seri sızdırmaz çelik gövdesiyle saatinizin içini korur.",
    image: "/products/cr2450/front-sm.webp",
    alt: "Maxycell CR2450 blister",
  },
  {
    n: "03",
    kicker: "Güven · Cıvasız, çocuk güvenlikli",
    title: "Güç, vicdanla birlikte gelir.",
    text: "Yüzde sıfır cıva ve kadmiyum, CE ve RoHS. Çocuk güvenlikli blister ve açık uyarılar: lüks, en küçük kullanıcıyı da düşünmektir.",
    image: "/products/ag13/front-sm.webp",
    alt: "Maxycell AG13 blister",
  },
];

const ease = [0.16, 1, 0.3, 1] as const;

/** Brand story as three calm editorial tiles; small, crisp product images instead of crops. */
export function Story() {
  return (
    <section className="relative scroll-mt-20 py-24 sm:py-32" aria-labelledby="hikaye">
      <div className="container-x">
        <div className="max-w-2xl">
          <p className="eyebrow">Hikâye</p>
          <h2 id="hikaye" className="serif mt-3 text-4xl font-medium text-white sm:text-6xl">
            New York&apos;tan <span className="text-gold italic">Türkiye</span>&apos;ye.
          </h2>
        </div>
        <div className="mt-12 grid gap-4 lg:grid-cols-3">
          {chapters.map((c, i) => (
            <motion.article
              key={c.n}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-10% 0px" }}
              transition={{ duration: 0.7, delay: i * 0.1, ease }}
              className="glass-flat flex h-full flex-col p-6 sm:p-7"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-xs tracking-[0.3em] text-gold-2/80">{c.n}</p>
                  <p className="eyebrow mt-2 !text-white/55">{c.kicker}</p>
                </div>
                <div className="relative h-20 w-16 shrink-0 overflow-hidden rounded-xl bg-white/5">
                  <Image src={c.image} alt={c.alt} fill sizes="64px" className="object-contain p-1.5" />
                </div>
              </div>
              <h3 className="serif mt-6 text-3xl font-medium leading-tight text-white">{c.title}</h3>
              <p className="mt-4 text-sm leading-relaxed text-white/65">{c.text}</p>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}
