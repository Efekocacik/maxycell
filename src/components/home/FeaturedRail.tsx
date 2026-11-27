"use client";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Product } from "@/lib/types";
import { familyTint } from "@/lib/family";
import { formatPrice } from "@/lib/format";
import { AddToCartButton } from "@/components/AddToCartButton";
import { cn } from "@/lib/utils";
import { listingPrice, modelInStock, withSuffix } from "@/lib/packs";

function RailCard({ product }: { product: Product }) {
  const tint = familyTint[product.category];
  // One card per model (its single card); with packs the price is the "from" price and, when only bigger packs are in
  // stock, the button leads to the model page where the pack is chosen.
  const buyable = modelInStock(product);
  const packs = product.packInfo && product.packInfo.sellable > 1;
  const shown = listingPrice(product);
  return (
    <article data-vt-product data-rail-item className="group flex w-[17.5rem] shrink-0 snap-start flex-col sm:w-[19rem]">
      <Link href={`/urunler/${product.slug}`} draggable={false} className={cn("relative block aspect-[4/5] overflow-hidden rounded-3xl", tint.cls)}>
        <div data-vt-image className="absolute inset-6">
          <Image src={product.images.front.replace("-lg", "-md")} alt={product.name} fill sizes="19rem" draggable={false} className="object-contain drop-shadow-[0_18px_20px_rgba(12,16,24,0.16)] transition-transform duration-500 ease-out group-hover:scale-[1.05]" />
        </div>
        <span className="chip absolute bottom-4 left-4">{product.voltage}</span>
        {product.representativeImage && <span className="chip absolute left-4 top-4 !px-2 !py-0.5 !text-[10px]">Temsili görsel</span>}
        {!buyable && <span className="chip absolute right-4 top-4 !text-red">Stokta yok</span>}
      </Link>
      <div className="mt-4 flex items-start justify-between gap-3">
        <div>
          <Link href={`/urunler/${product.slug}`} draggable={false} className="text-2xl font-semibold tracking-tight">{product.model}</Link>
          <p className="mt-0.5 text-sm text-muted">{product.chemistry} · {packs ? `${withSuffix(product.piecesPerCard ?? product.packSize)} kart · ${product.packInfo!.sellable} seçenek` : product.countUnknown ? "karışık set" : withSuffix(product.packSize)}</p>
        </div>
        <p className="text-lg font-semibold tabular-nums">{formatPrice(shown.price)}{shown.from && <span className="text-sm font-normal text-muted">&apos;den</span>}</p>
      </div>
      {buyable && !product.inStock ? (
        <Link href={`/urunler/${product.slug}`} draggable={false} className="btn btn-primary mt-3 w-full !px-4 !py-2.5 text-sm">Paket seç</Link>
      ) : (
        <AddToCartButton product={product} size="sm" className="mt-3 w-full" openDrawer={false} />
      )}
    </article>
  );
}

const GAP = 24; // gap-6

/**
 * Scene 3. A sideways rail the visitor drives: arrows, mouse drag, trackpad / touch swipe, keyboard arrows (when focused).
 * It never hijacks the page scroll, so every product (and the "all models" card at the end) is one gesture away.
 */
export function FeaturedRail({ products: featured, total }: { products: Product[]; total: number }) {
  // Models that can be bought come first; sold-out ones follow (their button says "Stokta yok" and is disabled).
  const products = useMemo(() => [...featured.filter((p) => modelInStock(p)), ...featured.filter((p) => !modelInStock(p))], [featured]);
  const scroller = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(1);
  const [edges, setEdges] = useState({ start: true, end: false });
  const progress = useMotionValue(0);
  const bar = useSpring(progress, { stiffness: 260, damping: 34, mass: 0.4 });
  const count = products.length + 1; // + the "all models" card

  // Position → counter, progress bar and arrow states. Read once per frame at most.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const max = el.scrollWidth - el.clientWidth;
      const first = el.querySelector<HTMLElement>("[data-rail-item]");
      const step = first ? first.offsetWidth + GAP : el.clientWidth;
      progress.set(max > 0 ? el.scrollLeft / max : 1);
      const start = el.scrollLeft < 4;
      const end = el.scrollLeft > max - 4;
      const i = end ? count : Math.min(count, Math.max(1, Math.round(el.scrollLeft / step) + 1));
      setIndex((prev) => (prev === i ? prev : i));
      setEdges((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    el.addEventListener("scroll", onScroll, { passive: true });
    const ro = new ResizeObserver(onScroll);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", onScroll);
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [count, progress]);

  /** One "page" of cards per click (as many as fit), never fewer than one. */
  const go = useCallback(
    (dir: 1 | -1) => {
      const el = scroller.current;
      if (!el) return;
      const first = el.querySelector<HTMLElement>("[data-rail-item]");
      const step = first ? first.offsetWidth + GAP : el.clientWidth * 0.8;
      const perView = Math.max(1, Math.floor((el.clientWidth - 64) / step));
      el.scrollBy({ left: dir * step * perView, behavior: reduced ? "auto" : "smooth" });
    },
    [reduced],
  );

  // Mouse drag (touch and trackpads already scroll natively). Snapping is paused while dragging and the click that
  // ends a drag is swallowed, so a drag never opens a product by accident.
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const swallowClick = useRef(false);
  const [dragging, setDragging] = useState(false);
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || !scroller.current) return;
    drag.current = { x: e.clientX, left: scroller.current.scrollLeft, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const el = scroller.current;
    if (!d || !el) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 6) {
      d.moved = true;
      setDragging(true);
      el.setPointerCapture(e.pointerId);
    }
    if (d.moved) el.scrollLeft = d.left - dx;
  };
  const endDrag = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    swallowClick.current = true;
    setDragging(false); // snapping comes back and settles on the nearest card
    window.setTimeout(() => (swallowClick.current = false), 0);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
  };

  const arrow = "grid size-11 place-items-center rounded-full border border-line bg-white text-ink transition hover:border-ink disabled:cursor-default disabled:opacity-35 disabled:hover:border-line";

  return (
    <section className="py-20 sm:py-28" aria-label="Seçilmiş modeller">
      <div className="container-x flex items-end justify-between gap-6">
        <div>
          <p className="label-mono">Seçilmiş modeller</p>
          <h2 className="display mt-3 text-[clamp(2.2rem,5vw,4.5rem)]">En çok tercih edilenler.</h2>
        </div>
        <Link href="/urunler" className="btn btn-ghost hidden shrink-0 sm:inline-flex">Tüm {total} model <ArrowRight size={16} /></Link>
      </div>

      <div
        id="rail-track"
        ref={scroller}
        tabIndex={0}
        role="group"
        aria-label="Ürünler: sağa sola kaydırın ya da ok tuşlarını kullanın"
        data-testid="featured-rail"
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={(e) => {
          if (swallowClick.current) { e.preventDefault(); e.stopPropagation(); }
        }}
        className={cn(
          "rail-pad no-scrollbar mt-10 flex gap-6 overflow-x-auto overscroll-x-contain pb-2 focus-visible:outline-offset-[-2px]",
          dragging ? "cursor-grabbing select-none" : "snap-x snap-mandatory sm:cursor-grab",
        )}
      >
        {products.map((p) => <RailCard key={p.sku} product={p} />)}
        <Link
          href="/urunler"
          data-rail-item
          draggable={false}
          className="group flex aspect-[4/5] w-[17.5rem] shrink-0 snap-start flex-col justify-between rounded-3xl bg-ink p-7 text-white sm:w-[19rem]"
        >
          <span className="label-mono text-white/60">Koleksiyon</span>
          <span>
            <span className="block text-3xl font-semibold tracking-tight">Tüm {total} model</span>
            <span className="mt-2 block text-sm text-white/70">Lityum, alkalin ve özel boy piller.</span>
            <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold">Hepsini gör <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" /></span>
          </span>
        </Link>
      </div>

      <div className="container-x mt-6 flex items-center gap-4">
        <span className="font-mono text-xs tabular-nums text-muted" aria-live="polite">{String(index).padStart(2, "0")} / {String(count).padStart(2, "0")}</span>
        <div className="h-px flex-1 bg-line"><motion.div style={{ scaleX: bar }} className="h-px origin-left bg-ink" /></div>
        <div className="flex items-center gap-2">
          <button type="button" className={arrow} onClick={() => go(-1)} disabled={edges.start} aria-label="Önceki ürünler" aria-controls="rail-track"><ArrowLeft size={18} /></button>
          <button type="button" className={arrow} onClick={() => go(1)} disabled={edges.end} aria-label="Sonraki ürünler" aria-controls="rail-track"><ArrowRight size={18} /></button>
        </div>
      </div>
    </section>
  );
}
