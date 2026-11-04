"use client";
import { useRef } from "react";
import { motion, useScroll, useTransform } from "motion/react";
import { usePrefersReducedMotion } from "@/lib/usePrefersReducedMotion";
import { Baby, Banknote, ShieldCheck, Truck } from "lucide-react";
import { CardSecureVisual } from "@/components/checkout/CardSecureVisual";
import { PaymentLogos } from "@/components/PaymentLogos";
import { duration, ease } from "@/lib/motion";
import { DISPATCH_NOTE } from "@/lib/shipping";

const PROMISES = [
  { icon: ShieldCheck, title: "3D Secure ile ödeme", text: "Her kart ödemesi bankanızın doğrulamasından geçer." },
  { icon: Banknote, title: "Kapıda ödeme", text: "Ürünü teslim alırken nakit ya da kartla ödeyin." },
  { icon: Truck, title: "Hızlı kargo", text: DISPATCH_NOTE },
  { icon: Baby, title: "Çocuk güvenlikli ambalaj", text: "Düğme pillerin yutulmasına karşı çocuk güvenlikli blister." },
];

// iyzico is shown by its official logo band (PaymentLogos), not as a text chip.
const CHIPS = ["3D Secure", "Kapıda ödeme", "Havale / EFT"];

/**
 * Scene 5. A calm green panel (the colour of "safe") that answers the one question before a purchase:
 * is it safe to pay here? The card tilts upright as the panel crosses the screen; the four promises
 * arrive one after another. Transforms and opacity only.
 */
export function TrustPromise({ sampleAmount, sampleCaption }: { sampleAmount?: string; sampleCaption?: string }) {
  const ref = useRef<HTMLElement>(null);
  const reduced = usePrefersReducedMotion();
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start end", "center center"] });
  const rotateX = useTransform(p, [0, 1], [24, 0]);
  const rotateZ = useTransform(p, [0, 1], [-5, 0]);
  const y = useTransform(p, [0, 1], [60, 0]);

  return (
    <section ref={ref} className="py-24 sm:py-32" aria-labelledby="guven-baslik">
      <div className="container-x">
        <div className="grid items-center gap-12 rounded-[2rem] border border-green/15 bg-tint-green px-6 py-12 sm:px-10 sm:py-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:px-14">
          <div>
            <motion.p initial={reduced ? false : { opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} className="label-mono !text-[#0b7a44]">
              Güvenle satın alın
            </motion.p>
            <motion.h2
              id="guven-baslik"
              initial={reduced ? false : { opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-10% 0px" }}
              transition={{ duration: duration.slow, ease: ease.out }}
              className="display mt-4 text-[clamp(2.2rem,5vw,4.4rem)]"
            >
              Ödemeniz bankanızda onaylanır.
            </motion.h2>
            <motion.p
              initial={reduced ? false : { opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-10% 0px" }}
              transition={{ duration: duration.slow, delay: 0.08, ease: ease.out }}
              className="mt-5 max-w-lg text-lg text-ink-2"
            >
              Kart bilgileriniz sitede saklanmaz. Dilerseniz hiç kart girmeden, kapıda ödersiniz.
            </motion.p>
            <ul className="mt-9 grid gap-3 sm:grid-cols-2">
              {PROMISES.map((item, i) => (
                <motion.li
                  key={item.title}
                  initial={reduced ? false : { opacity: 0, y: 22 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-8% 0px" }}
                  transition={{ duration: duration.slow, delay: 0.1 + i * 0.08, ease: ease.out }}
                  className="flex items-start gap-3 rounded-2xl bg-white/70 p-4"
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-green text-white"><item.icon size={19} aria-hidden="true" /></span>
                  <span className="min-w-0">
                    <span className="block text-[0.95rem] font-semibold">{item.title}</span>
                    <span className="mt-0.5 block text-sm leading-snug text-ink-2">{item.text}</span>
                  </span>
                </motion.li>
              ))}
            </ul>
          </div>

          <div>
            <motion.div style={reduced ? undefined : { rotateX, rotateZ, y, transformPerspective: 1100 }}>
              <CardSecureVisual amount={sampleAmount} caption={sampleCaption} className="max-w-[24rem]" />
            </motion.div>
            <ul className="mt-9 flex flex-wrap justify-center gap-2" aria-label="Ödeme yöntemleri">
              {CHIPS.map((c) => (
                <li key={c} className="chip">{c}</li>
              ))}
            </ul>
            <div className="mt-4 flex justify-center">
              <PaymentLogos variant="checkout" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
