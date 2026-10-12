"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { motion, useMotionValueEvent, useScroll, useTransform } from "motion/react";
import { ArrowRight } from "lucide-react";
import type { Product } from "@/lib/types";
import { familyTint } from "@/lib/family";
import { formatPrice } from "@/lib/format";
import { AddToCartButton } from "@/components/AddToCartButton";
import { cn } from "@/lib/utils";

function RailCard({ product }: { product: Product }) {
  const tint = familyTint[product.category];
  return (
    <article data-vt-product className="group flex w-[17.5rem] shrink-0 snap-start flex-col sm:w-[19rem]">
      <Link href={`/urunler/${product.slug}`} className={cn("relative block aspect-[4/5] overflow-hidden rounded-3xl", tint.cls)}>
        <div data-vt-image className="absolute inset-6">
          <Image src={product.images.front.replace("-lg", "-md")} alt={product.name} fill sizes="19rem" className="object-contain drop-shadow-[0_18px_20px_rgba(12,16,24,0.16)] transition-transform duration-500 ease-out group-hover:scale-[1.05]" />
        </div>
        <span className="chip absolute bottom-4 left-4">{product.voltage}</span>
      </Link>
      <div className="mt-4 flex items-start justify-between gap-3">
        <div>
          <Link href={`/urunler/${product.slug}`} className="text-2xl font-semibold tracking-tight">{product.model}</Link>
          <p className="mt-0.5 text-sm text-muted">{product.chemistry} · {product.packSize}&apos;li</p>
        </div>
        <p className="text-lg font-semibold tabular-nums">{formatPrice(product.price)}</p>
      </div>
      <AddToCartButton product={product} size="sm" className="mt-3 w-full" openDrawer={false} />
    </article>
  );
}

/**
 * Scene 3. On wide screens the page scroll drives a horizontal track (a pinned stage whose runway is as long as
 * the track overflow); on phones it is a plain snap scroller, which is what thumbs expect.
 */
export function FeaturedRail({ products }: { products: Product[] }) {
  const ref = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [dist, setDist] = useState(0);
  const [vh, setVh] = useState(800);
  const [index, setIndex] = useState(1);
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const x = useTransform(p, [0, 1], [0, -dist]);
  const bar = useTransform(p, [0, 1], [0, 1]);

  useEffect(() => {
    const measure = () => {
      const track = trackRef.current;
      if (!track) return;
      setDist(Math.max(0, track.scrollWidth - window.innerWidth + 48));
      setVh(window.innerHeight);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (trackRef.current) ro.observe(trackRef.current);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [products.length]);

  useMotionValueEvent(p, "change", (v) => {
    const i = Math.min(products.length, Math.max(1, Math.round(v * (products.length - 1)) + 1));
    setIndex((prev) => (prev === i ? prev : i));
  });

  const head = (
    <div className="container-x flex items-end justify-between gap-6">
      <div>
        <p className="label-mono">Seçilmiş modeller</p>
        <h2 className="display mt-3 text-[clamp(2.2rem,5vw,4.5rem)]">En çok tercih edilenler.</h2>
      </div>
      <Link href="/urunler" className="btn btn-ghost hidden shrink-0 sm:inline-flex">Tüm {18} model <ArrowRight size={16} /></Link>
    </div>
  );

  return (
    <>
      {/* Phones: native snap scroller */}
      <section className="py-20 md:hidden" aria-label="Seçilmiş modeller">
        {head}
        <div className="no-scrollbar mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2">
          {products.map((pr) => <RailCard key={pr.sku} product={pr} />)}
        </div>
        <div className="container-x mt-6 sm:hidden"><Link href="/urunler" className="btn btn-ghost w-full">Tüm modelleri gör <ArrowRight size={16} /></Link></div>
      </section>

      {/* Desktop: scroll-driven horizontal track */}
      <section ref={ref} className="relative hidden md:block" style={{ height: dist + vh }} aria-label="Seçilmiş modeller">
        <div className="sticky top-0 flex h-svh flex-col justify-center gap-10 overflow-hidden pt-[72px]">
          {head}
          <motion.div ref={trackRef} style={{ x }} className="flex w-max gap-6 pl-[max(2rem,calc((100vw-80rem)/2+2rem))] pr-12">
            {products.map((pr) => <RailCard key={pr.sku} product={pr} />)}
          </motion.div>
          <div className="container-x flex items-center gap-4">
            <span className="font-mono text-xs tabular-nums text-muted">{String(index).padStart(2, "0")} / {String(products.length).padStart(2, "0")}</span>
            <div className="h-px flex-1 bg-line"><motion.div style={{ scaleX: bar }} className="h-px origin-left bg-ink" /></div>
          </div>
        </div>
      </section>
    </>
  );
}
