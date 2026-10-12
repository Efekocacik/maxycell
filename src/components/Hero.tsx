"use client";
import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { gsap } from "@/lib/gsap";
import { useGSAP } from "@gsap/react";
import { ArrowRight, ShieldCheck, Timer, Leaf } from "lucide-react";

const words = ["Enerji.", "Hassasiyet.", "Süreklilik."];

export function Hero() {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    const tl = gsap.timeline({ defaults: { ease: "power4.out" } });
    tl.from("[data-hero-chip]", { y: 16, opacity: 0, duration: 0.6 })
      .from("[data-hero-word]", { yPercent: 110, opacity: 0, duration: 1, stagger: 0.12 }, "-=0.3")
      .from("[data-hero-copy]", { y: 20, opacity: 0, duration: 0.8 }, "-=0.6")
      .from("[data-hero-cta] > *", { y: 16, opacity: 0, stagger: 0.1, duration: 0.6 }, "-=0.5")
      .from("[data-hero-pack]", { y: 60, opacity: 0, rotate: 6, scale: 0.92, duration: 1.3, stagger: 0.12, ease: "expo.out" }, "-=1.1")
      .from("[data-hero-ring]", { scale: 0.6, opacity: 0, duration: 1.4, ease: "expo.out" }, "-=1.2")
      .from("[data-hero-stat]", { y: 14, opacity: 0, stagger: 0.08, duration: 0.6 }, "-=0.8");
    // Background tabs throttle requestAnimationFrame; never leave the hero half-revealed.
    if (document.hidden) tl.progress(1);

    gsap.to("[data-hero-ring]", { rotate: 360, duration: 40, repeat: -1, ease: "none" });
    gsap.to("[data-hero-pack='1']", { y: -12, duration: 3.2, yoyo: true, repeat: -1, ease: "sine.inOut" });
    gsap.to("[data-hero-pack='2']", { y: -8, duration: 2.6, yoyo: true, repeat: -1, ease: "sine.inOut", delay: 0.4 });
    gsap.to("[data-hero-pack='3']", { y: -10, duration: 2.9, yoyo: true, repeat: -1, ease: "sine.inOut", delay: 0.8 });

    // Parallax on scroll
    gsap.to("[data-hero-visual]", {
      yPercent: 12,
      ease: "none",
      scrollTrigger: { trigger: root.current, start: "top top", end: "bottom top", scrub: true },
    });
  }, { scope: root });

  return (
    <section ref={root} className="relative overflow-hidden bg-night text-white">
      <div className="absolute inset-0 grid-bg-dark" />
      <div className="absolute -left-40 top-10 h-[34rem] w-[34rem] glow-blue" />
      <div className="absolute right-0 -bottom-40 h-[28rem] w-[28rem] glow-red opacity-70" />
      <div className="absolute inset-0 noise" />

      <div className="container-x relative grid min-h-[calc(100dvh-72px)] items-center gap-10 py-14 lg:grid-cols-[1.05fr_1fr] lg:py-20">
        <div className="relative z-10">
          <span data-hero-chip className="chip !bg-white/10 !text-white !border-white/15 backdrop-blur">
            <span className="status-dot !shadow-[0_0_0_4px_rgba(21,184,107,0.25)]" /> New York · Est. Maxycell
          </span>
          <h1 className="mt-6 text-[2.75rem] leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl lg:text-7xl">
            {words.map((w, i) => (
              <span key={w} className="block overflow-hidden py-1">
                <span data-hero-word className={`block ${i === 1 ? "text-blue-glow" : ""}`}>{w}</span>
              </span>
            ))}
          </h1>
          <p data-hero-copy className="mt-6 max-w-xl text-base leading-relaxed text-white/65 sm:text-lg">
            CR lityum, AG alkalin ve özel boy pillerde cihazınıza tam uyumlu güç. %0 cıva,
            10 yıla varan raf ömrü, çocuk güvenlikli blister. Kapıda ödeyin, aynı gün kargolayalım.
          </p>
          <div data-hero-cta className="mt-8 flex flex-wrap gap-3">
            <Link href="/urunler" className="btn btn-primary !py-4 !px-7">
              Ürünleri Keşfet <ArrowRight size={18} />
            </Link>
            <Link href="/kategori/lityum-dugme" className="btn btn-light !py-4 !px-7">
              CR2032 Hemen Al
            </Link>
          </div>
          <dl className="mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-white/10 pt-6">
            {[
              { Icon: Timer, k: "10 yıl", v: "raf ömrü" },
              { Icon: Leaf, k: "%0", v: "cıva · kadmiyum" },
              { Icon: ShieldCheck, k: "CE", v: "sertifikalı" },
            ].map(({ Icon, k, v }) => (
              <div key={k} data-hero-stat>
                <dt className="flex items-center gap-1.5 text-xl font-bold"><Icon size={18} className="text-blue-glow" />{k}</dt>
                <dd className="text-xs text-white/55 font-mono uppercase tracking-wider">{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div data-hero-visual className="relative mx-auto aspect-square w-full max-w-[34rem] lg:max-w-none">
          <div data-hero-ring className="absolute inset-[6%] rounded-full border border-dashed border-blue-glow/30" />
          <div className="absolute inset-[22%] rounded-full border border-white/10" />
          <div className="absolute inset-[38%] rounded-full bg-blue/20 blur-2xl" />
          <div data-hero-pack="1" className="absolute left-[8%] top-[12%] w-[44%] drop-shadow-[0_40px_60px_rgba(21,103,230,0.45)]">
            <Image src="/products/cr2032/front-md.webp" alt="Maxycell CR2032 lityum pil" width={640} height={850} className="h-auto w-full rounded-2xl" priority />
          </div>
          <div data-hero-pack="2" className="absolute right-[6%] top-[22%] w-[42%] drop-shadow-[0_40px_60px_rgba(230,59,46,0.35)]">
            <Image src="/products/ag13/front-md.webp" alt="Maxycell AG13 alkalin pil" width={640} height={850} className="h-auto w-full rounded-2xl" priority />
          </div>
          <div data-hero-pack="3" className="absolute bottom-[4%] left-[32%] w-[18%] drop-shadow-[0_30px_50px_rgba(255,200,61,0.35)]">
            <Image src="/products/23a/front-md.webp" alt="Maxycell 23A 12V pil" width={320} height={900} className="h-auto w-full rounded-2xl" priority />
          </div>
        </div>
      </div>

      <div className="relative border-t border-white/10 bg-night-2/60 backdrop-blur">
        <div className="overflow-hidden py-3">
          <div className="flex w-max animate-marquee gap-10 whitespace-nowrap text-xs font-mono uppercase tracking-[0.2em] text-white/50">
            {Array.from({ length: 2 }).map((_, k) => (
              <span key={k} className="flex gap-10">
                {["CR2032", "CR2025", "CR2450", "AG13 / LR44", "AG10 / LR1130", "23A 12V", "27A 12V", "4LR44 6V", "LR1 / N", "Kapıda Ödeme", "Aynı Gün Kargo", "%0 Cıva"].map((t) => (
                  <span key={t} className="flex items-center gap-10"><span>{t}</span><span className="text-blue-glow">◆</span></span>
                ))}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
