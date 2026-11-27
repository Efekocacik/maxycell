"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Product } from "@/lib/types";
import { formatPrice } from "@/lib/format";
import { duration, ease } from "@/lib/motion";
import { packLabel } from "@/lib/packs";
import { AddToCartButton } from "./AddToCartButton";
import { WithPack } from "./PackSelector";

/**
 * Slides up once the main buy box has scrolled out of view, so "add to cart" is never far away. It sells the pack
 * selected in the buy box (`?kart=N`), so both always agree.
 */
export function StickyBuyBar({ options, targetId = "buy-box" }: { options: Product[]; targetId?: string }) {
  return <WithPack options={options}>{(selected) => <Bar product={selected} targetId={targetId} />}</WithPack>;
}

function Bar({ product, targetId }: { product: Product; targetId: string }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const el = document.getElementById(targetId);
    if (!el) return;
    // Scroll position, not an IntersectionObserver: an observer only reports when the box enters or leaves the
    // screen, so a fling or jump that passes it in a single frame would never show the bar.
    let raf = 0;
    const update = () => {
      raf = 0;
      setShow(el.getBoundingClientRect().bottom < 0);
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(raf);
    };
  }, [targetId]);

  if (product.comingSoon) return null; // nothing to buy, and the price would be a placeholder

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ y: "110%" }}
          animate={{ y: 0, transition: { duration: duration.base, ease: ease.out } }}
          exit={{ y: "110%", transition: { duration: duration.fast, ease: ease.in } }}
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95"
        >
          <div className="container-x flex items-center gap-4 py-3">
            <div className="relative hidden h-12 w-10 shrink-0 sm:block"><Image src={product.images.front.replace("-lg", "-sm")} alt="" fill sizes="40px" className="object-contain" /></div>
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 break-words font-semibold leading-tight">{product.model} <span className="font-normal text-muted">· {packLabel(product)}</span></p>
              <p className="text-sm tabular-nums text-ink-2">{formatPrice(product.price)}</p>
            </div>
            <AddToCartButton product={product} size="sm" className="shrink-0 !px-6" />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
