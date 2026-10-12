"use client";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Trash2 } from "lucide-react";
import { useCart, selectSubtotal } from "@/store/cart";
import { formatPrice } from "@/lib/format";
import { shippingFor, FREE_SHIPPING_THRESHOLD } from "@/lib/shipping";
import { QuantityStepper } from "./QuantityStepper";
import { useHydrated } from "@/lib/useHydrated";

export function CartPage() {
  const { items, setQuantity, remove, clear } = useCart();
  const subtotal = useCart(selectSubtotal);
  const hydrated = useHydrated();
  const shipping = shippingFor(subtotal);

  if (!hydrated) return <div className="container-x py-14 min-h-[50vh]" />;

  return (
    <div className="container-x py-10 sm:py-14">
      <p className="label-mono">Sepet</p>
      <h1 className="mt-2 text-4xl font-extrabold tracking-tight">Sepetiniz</h1>

      {items.length === 0 ? (
        <div className="card mt-8 p-14 text-center">
          <p className="text-lg font-semibold">Sepetiniz boş</p>
          <p className="mt-1 text-muted">Pil kodunuzu arayın ya da kategorilerden seçin.</p>
          <Link href="/urunler" className="btn btn-primary mt-6">Ürünlere git <ArrowRight size={18} /></Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-[1.5fr_1fr]">
          <div className="card divide-y divide-line">
            {items.map((i) => (
              <div key={i.product.sku} className="flex gap-4 p-4 sm:p-5">
                <Link href={`/urunler/${i.product.slug}`} className="relative h-28 w-24 shrink-0 overflow-hidden rounded-xl bg-surface-2">
                  <Image src={i.product.images.front.replace("-lg", "-sm")} alt={i.product.name} fill sizes="96px" className="object-contain p-2" />
                </Link>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Link href={`/urunler/${i.product.slug}`} className="font-bold hover:text-blue">{i.product.model} · {i.product.packSize}&apos;li</Link>
                      <p className="text-sm text-muted">{i.product.chemistry} {i.product.voltage} · {formatPrice(i.product.price)} / paket</p>
                    </div>
                    <button type="button" onClick={() => remove(i.product.sku)} className="text-muted hover:text-red" aria-label="Kaldır"><Trash2 size={18} /></button>
                  </div>
                  <div className="mt-auto flex items-center justify-between pt-3">
                    <QuantityStepper value={i.quantity} max={i.product.maxQuantity ?? 99} onChange={(v) => setQuantity(i.product.sku, v)} size="sm" />
                    <span className="text-lg font-bold tabular-nums">{formatPrice(i.product.price * i.quantity)}</span>
                  </div>
                </div>
              </div>
            ))}
            <div className="flex justify-between p-4 text-sm">
              <Link href="/urunler" className="text-blue font-medium">← Alışverişe devam</Link>
              <button type="button" onClick={clear} className="text-muted hover:text-red">Sepeti boşalt</button>
            </div>
          </div>

          <aside className="card h-fit p-6 lg:sticky lg:top-24">
            <h2 className="text-lg font-bold">Özet</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between"><dt className="text-muted">Ara toplam</dt><dd className="font-semibold">{formatPrice(subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Kargo</dt><dd className="font-semibold">{shipping === 0 ? "Ücretsiz" : formatPrice(shipping)}</dd></div>
              {shipping > 0 && <p className="text-xs text-muted">{formatPrice(FREE_SHIPPING_THRESHOLD - subtotal)} daha ekleyin, kargo ücretsiz olsun.</p>}
              <div className="flex justify-between border-t border-line pt-3 text-base"><dt className="font-semibold">Toplam</dt><dd className="text-xl font-bold">{formatPrice(subtotal + shipping)}</dd></div>
            </dl>
            <Link href="/odeme" className="btn btn-primary mt-6 w-full !py-4">Ödemeye Geç <ArrowRight size={18} /></Link>
            <p className="mt-3 text-center text-xs text-muted">Kapıda ödemede +{formatPrice(24.9)} hizmet bedeli uygulanır.</p>
          </aside>
        </div>
      )}
    </div>
  );
}
