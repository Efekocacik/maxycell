"use client";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Trash2 } from "lucide-react";
import { useCart, selectSubtotal } from "@/store/cart";
import { formatPrice } from "@/lib/format";
import { shippingFor, FREE_SHIPPING_THRESHOLD } from "@/lib/shipping";
import { duration, ease } from "@/lib/motion";
import { QuantityStepper } from "./QuantityStepper";
import { AnimatedNumber } from "./AnimatedNumber";
import { useHydrated } from "@/lib/useHydrated";
import { DeliveryNote } from "@/components/DeliveryTruck";
import { UnavailableNotice } from "@/components/UnavailableNotice";
import { lineNote } from "@/lib/availability";
import { productHref, shortName } from "@/lib/packs";

export function CartPage() {
  const { items, setQuantity, remove, clear, unavailable } = useCart();
  const subtotal = useCart(selectSubtotal);
  const hydrated = useHydrated();
  const shipping = shippingFor(subtotal);
  const flag = new Map(unavailable.map((u) => [u.sku, u]));

  if (!hydrated) {
    return (
      <div className="container-x py-14" aria-busy="true" aria-label="Sepet yükleniyor">
        <div className="h-3 w-16 animate-pulse rounded bg-surface-2" />
        <div className="mt-4 h-10 w-56 animate-pulse rounded-xl bg-surface-2" />
        <div className="mt-8 h-64 animate-pulse rounded-3xl bg-surface" />
      </div>
    );
  }

  return (
    <div className="container-x py-12 sm:py-16">
      <p className="label-mono">Sepet</p>
      <h1 className="mt-3 text-4xl font-medium tracking-tight sm:text-5xl">Sepetiniz</h1>

      {items.length === 0 ? (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: duration.base, ease: ease.out }} className="card mt-8 p-14 text-center">
          <p className="text-lg font-semibold">Sepetiniz boş</p>
          <p className="mt-1 text-muted">Pil kodunuzu arayın ya da kategorilerden seçin.</p>
          <Link href="/urunler" className="btn btn-primary mt-6">Ürünlere git <ArrowRight size={18} /></Link>
        </motion.div>
      ) : (
        <>
        <UnavailableNotice className="mt-8" />
        <div className="mt-8 grid gap-8 lg:grid-cols-[1.5fr_1fr]">
          <div className="card divide-y divide-line">
            <AnimatePresence initial={false} mode="popLayout">
              {items.map((i) => (
                <motion.div
                  key={i.product.sku}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: duration.base, ease: ease.out } }}
                  exit={{ opacity: 0, x: 32, transition: { duration: duration.fast, ease: ease.in } }}
                  className="flex gap-4 p-4 sm:p-5"
                >
                  <Link href={productHref(i.product)} className="relative h-28 w-24 shrink-0 overflow-hidden rounded-xl bg-surface-2">
                    <Image src={i.product.images.front.replace("-lg", "-sm")} alt={i.product.name} fill sizes="96px" className="object-contain p-2" />
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link href={productHref(i.product)} className="break-words font-bold hover:text-blue-glow">{shortName(i.product)}</Link>
                        <p className="text-sm text-muted">{i.product.chemistry} {i.product.voltage} · {formatPrice(i.product.price)} / paket</p>
                        {flag.get(i.product.sku) && <p className="mt-1 text-sm font-semibold text-red">{lineNote(flag.get(i.product.sku)!)}</p>}
                      </div>
                      <button type="button" onClick={() => remove(i.product.sku)} className="-mr-2 -mt-2 grid h-11 w-11 place-items-center text-muted transition-colors hover:text-red" aria-label={`${i.product.model} kaldır`}><Trash2 size={18} /></button>
                    </div>
                    <div className="mt-auto flex items-center justify-between pt-3">
                      <QuantityStepper value={i.quantity} max={i.product.maxQuantity ?? 99} onChange={(v) => setQuantity(i.product.sku, v)} size="sm" />
                      <span className="text-lg font-bold tabular-nums"><AnimatedNumber value={i.product.price * i.quantity} /></span>
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            <div className="flex justify-between p-4 text-sm">
              <Link href="/urunler" className="font-medium text-blue-glow">← Alışverişe devam</Link>
              <button type="button" onClick={clear} className="text-muted transition-colors hover:text-red">Sepeti boşalt</button>
            </div>
          </div>

          <aside className="card h-fit p-6 lg:sticky lg:top-24">
            <h2 className="text-xl font-medium">Özet</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between"><dt className="text-muted">Ara toplam</dt><dd className="font-semibold tabular-nums"><AnimatedNumber value={subtotal} /></dd></div>
              <div className="flex justify-between"><dt className="text-muted">Kargo</dt><dd className="font-semibold">{shipping === 0 ? "Ücretsiz" : formatPrice(shipping)}</dd></div>
              {shipping > 0 && FREE_SHIPPING_THRESHOLD > 0 && <p className="text-xs text-muted">{formatPrice(FREE_SHIPPING_THRESHOLD - subtotal)} daha ekleyin, kargo ücretsiz olsun.</p>}
              <div className="flex justify-between border-t border-line pt-3 text-base"><dt className="font-semibold">Toplam</dt><dd className="text-xl font-bold tabular-nums"><AnimatedNumber value={subtotal + shipping} /></dd></div>
            </dl>
            <p className="mt-2 text-right text-xs text-muted">Ürün fiyatlarına KDV dahildir.</p>
            <DeliveryNote className="mt-5" />
            {unavailable.length > 0 ? (
              <button type="button" disabled className="btn btn-primary mt-4 w-full !py-4">Ödemeye Geç <ArrowRight size={18} /></button>
            ) : (
              <Link href="/odeme" className="btn btn-primary btn-pulse mt-4 w-full !py-4">Ödemeye Geç <ArrowRight size={18} /></Link>
            )}
            {unavailable.length > 0 && <p className="mt-2 text-center text-xs text-muted">Önce sepeti güncelleyin.</p>}
            <p className="mt-3 text-center text-xs text-muted">Kargo ve ek ücretler ödeme adımında kesinleşir.</p>
          </aside>
        </div>
        </>
      )}
    </div>
  );
}
