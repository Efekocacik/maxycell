"use client";
import Image from "next/image";
import { motion, useReducedMotion } from "motion/react";
import { ease } from "@/lib/motion";

/** Three packs, one per family colour, fanned over the wordmark. They rise in once when the footer arrives and then hover. */
const PACKS = [
  { slug: "cr2450", alt: "Maxycell CR2450 lityum pil", rotate: -13, x: "-52%", y: 6, delay: 0.1 },
  { slug: "4lr44", alt: "Maxycell 4LR44 özel boy alkalin pil", rotate: 0, x: "0%", y: -8, delay: 0 },
  { slug: "ag10", alt: "Maxycell AG10 alkalin düğme pil", rotate: 12, x: "52%", y: 8, delay: 0.2 },
];

export function FooterPacks() {
  const reduced = useReducedMotion();
  return (
    <div className="pointer-events-none absolute bottom-[36%] right-[9%] z-10 hidden h-[clamp(7rem,15vw,13rem)] w-[clamp(9rem,20vw,17rem)] sm:block" aria-hidden="true">
      {PACKS.map((p) => (
        <motion.div
          key={p.slug}
          initial={reduced ? false : { opacity: 0, y: 60, rotate: p.rotate * 1.6 }}
          whileInView={{ opacity: 1, y: 0, rotate: p.rotate }}
          viewport={{ once: true, margin: "0px 0px -10% 0px" }}
          transition={{ duration: 0.9, delay: p.delay, ease: ease.out }}
          className="absolute left-1/2 top-0 w-[48%]"
          style={{ translate: p.x }}
        >
          <motion.div animate={reduced ? undefined : { y: [0, p.y, 0] }} transition={{ duration: 5 + p.delay * 8, ease: "easeInOut", repeat: Infinity }} className="relative aspect-[3/4] drop-shadow-[0_22px_26px_rgba(0,0,0,0.45)]">
            <Image src={`/products/${p.slug}/front-cut-md.webp`} alt={p.alt} fill sizes="(min-width: 1024px) 9rem, 7rem" className="object-contain" />
          </motion.div>
        </motion.div>
      ))}
    </div>
  );
}
