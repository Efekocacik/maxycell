"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, ShoppingBag, Trash2, X } from "lucide-react";
import { useCart, selectSubtotal, selectCount } from "@/store/cart";
import { formatPrice } from "@/lib/format";
import { DISPATCH_SHORT, FREE_SHIPPING_THRESHOLD, shippingFor } from "@/lib/shipping";
import { duration, ease, spring } from "@/lib/motion";
import { QuantityStepper } from "./QuantityStepper";
import { AnimatedNumber } from "./AnimatedNumber";
import { DeliveryNote } from "@/components/DeliveryTruck";
import { UnavailableNotice } from "@/components/UnavailableNotice";
import { lineNote } from "@/lib/availability";
import { packLabel, productHref } from "@/lib/packs";

/** Cart drawer: unmounted when closed, spring-in panel, shared line animations with the cart page. */
export function CartDrawer() {
  const { items, isOpen, close, setQuantity, remove, unavailable } = useCart();
  const subtotal = useCart(selectSubtotal);
  const count = useCart(selectCount);
  const closeRef = useRef<HTMLButtonElement>(null);
  const shipping = shippingFor(subtotal);
  const remaining = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
  const progress = FREE_SHIPPING_THRESHOLD > 0 ? Math.min(1, subtotal / FREE_SHIPPING_THRESHOLD) : 0;
  const flag = new Map(unavailable.map((u) => [u.sku, u]));

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [isOpen, close]);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            key="backdrop"
            aria-hidden
            onClick={close}
            className="fixed inset-0 z-50 bg-ink/40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: duration.fast } }}
            exit={{ opacity: 0, transition: { duration: duration.fast, ease: ease.in } }}
          />
          <motion.aside
            key="panel"
            role="dialog"
            aria-modal="true"
            aria-label="Sepet"
            className="fixed right-0 top-0 z-50 flex h-dvh w-full max-w-md flex-col border-l border-line bg-surface"
            initial={{ x: "100%" }}
            animate={{ x: 0, transition: spring.sheet }}
            exit={{ x: "100%", transition: { duration: duration.base, ease: ease.in } }}
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div className="flex items-center gap-2">
                <ShoppingBag size={20} className="text-blue-glow" />
                <h2 className="text-lg font-bold">Sepetim</h2>
                <span className="chip chip-blue">{count} ürün</span>
              </div>
              <button ref={closeRef} type="button" onClick={close} className="grid h-11 w-11 place-items-center rounded-full hover:bg-ink/5" aria-label="Kapat">
                <X size={20} />
              </button>
            </div>

            {FREE_SHIPPING_THRESHOLD > 0 && items.length > 0 && (
              <div className="px-5 pt-4">
                <div className="mb-2 flex justify-between text-xs">
                  <span className="text-muted">
                    {remaining > 0 ? <>Ücretsiz kargoya <b className="text-ink">{formatPrice(remaining)}</b> kaldı</> : <span className="font-semibold text-green">Ücretsiz kargo kazandınız</span>}
                  </span>
                  <span className="font-mono text-muted">{formatPrice(FREE_SHIPPING_THRESHOLD)}</span>
                </div>
                <div className="h-1 overflow-hidden rounded-full bg-line">
                  <motion.div className="h-full origin-left rounded-full bg-blue-glow" initial={false} animate={{ scaleX: progress }} transition={{ duration: duration.slow, ease: ease.out }} style={{ width: "100%" }} />
                </div>
              </div>
            )}

            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              <UnavailableNotice />
              {items.length === 0 && (
                <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="py-16 text-center">
                  <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-blue-soft text-blue-glow"><ShoppingBag /></div>
                  <p className="font-semibold">Sepetiniz boş</p>
                  <p className="mt-1 text-sm text-muted">Pillerinizi seçin. {DISPATCH_SHORT}.</p>
                  <Link href="/urunler" onClick={close} className="btn btn-night mt-6">Ürünlere git</Link>
                </motion.div>
              )}
              <AnimatePresence initial={false} mode="popLayout">
                {items.map((i) => (
                  <motion.div
                    key={i.product.sku}
                    layout
                    initial={{ opacity: 0, x: 24 }}
                    animate={{ opacity: 1, x: 0, transition: { duration: duration.base, ease: ease.out } }}
                    exit={{ opacity: 0, x: 40, transition: { duration: duration.fast, ease: ease.in } }}
                    className="flex gap-3 rounded-2xl border border-line bg-bg p-3"
                  >
                    <Link href={productHref(i.product)} onClick={close} className="relative h-20 w-16 shrink-0 overflow-hidden rounded-xl bg-surface-2">
                      <Image src={i.product.images.front.replace("-lg", "-sm")} alt={i.product.name} fill sizes="64px" className="object-contain p-1" />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="break-words font-semibold leading-tight">{i.product.model} <span className="font-normal text-muted">· {packLabel(i.product)}</span></p>
                          <p className="text-xs text-muted">{i.product.chemistry} {i.product.voltage}</p>
                          {flag.get(i.product.sku) && <p className="text-xs font-semibold text-red">{lineNote(flag.get(i.product.sku)!)}</p>}
                        </div>
                        <button type="button" onClick={() => remove(i.product.sku)} className="-mr-2 -mt-2 grid h-10 w-10 place-items-center text-muted transition-colors hover:text-red" aria-label={`${i.product.model} kaldır`}><Trash2 size={16} /></button>
                      </div>
                      <div className="mt-2 flex items-center justify-between">
                        <QuantityStepper size="sm" value={i.quantity} max={i.product.maxQuantity ?? 99} onChange={(v) => setQuantity(i.product.sku, v)} />
                        <span className="font-bold tabular-nums"><AnimatedNumber value={i.product.price * i.quantity} /></span>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>

            {items.length > 0 && (
              <div className="space-y-3 border-t border-line px-5 py-4">
                <div className="flex justify-between text-sm"><span className="text-muted">Ara toplam</span><span className="font-semibold tabular-nums"><AnimatedNumber value={subtotal} /></span></div>
                <div className="flex justify-between text-sm"><span className="text-muted">Kargo</span><span className="font-semibold">{shipping === 0 ? "Ücretsiz" : formatPrice(shipping)}</span></div>
                <div className="flex justify-between border-t border-line pt-3 text-base"><span className="font-semibold">Toplam</span><span className="text-lg font-bold tabular-nums"><AnimatedNumber value={subtotal + shipping} /></span></div>
                <p className="text-right text-[11px] text-muted">Ürün fiyatlarına KDV dahildir.</p>
                <DeliveryNote />
                {unavailable.length > 0 ? (
                  <button type="button" disabled className="btn btn-primary w-full !py-4">Ödemeye Geç <ArrowRight size={18} /></button>
                ) : (
                  <Link href="/odeme" onClick={close} className="btn btn-primary btn-pulse w-full !py-4">
                    Ödemeye Geç <ArrowRight size={18} />
                  </Link>
                )}
                <p className="text-center text-[11px] text-muted">Kapıda nakit, kapıda kart ve online kart seçenekleri</p>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
