"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { gsap } from "@/lib/gsap";
import { ArrowRight, ShoppingBag, Trash2, X } from "lucide-react";
import { useCart, selectSubtotal, selectCount } from "@/store/cart";
import { formatPrice } from "@/lib/format";
import { FREE_SHIPPING_THRESHOLD, shippingFor } from "@/lib/shipping";
import { QuantityStepper } from "./QuantityStepper";

export function CartDrawer() {
  const { items, isOpen, close, setQuantity, remove } = useCart();
  const subtotal = useCart(selectSubtotal);
  const count = useCart(selectCount);
  const panel = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const shipping = shippingFor(subtotal);
  const remaining = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
  const progress = Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD) * 100);

  useEffect(() => {
    const p = panel.current, b = backdrop.current;
    if (!p || !b) return;
    if (isOpen) {
      document.body.style.overflow = "hidden";
      gsap.set([p, b], { display: "block" });
      gsap.to(b, { opacity: 1, duration: 0.3 });
      gsap.fromTo(p, { x: "100%" }, { x: 0, duration: 0.55, ease: "power4.out" });
      gsap.fromTo(p.querySelectorAll("[data-line]"), { x: 24, opacity: 0 }, { x: 0, opacity: 1, stagger: 0.06, delay: 0.15, duration: 0.5 });
    } else {
      document.body.style.overflow = "";
      gsap.to(b, { opacity: 0, duration: 0.25, onComplete: () => gsap.set(b, { display: "none" }) });
      gsap.to(p, { x: "100%", duration: 0.4, ease: "power3.in", onComplete: () => gsap.set(p, { display: "none" }) });
    }
  }, [isOpen]);

  useEffect(() => {
    if (bar.current) gsap.to(bar.current, { width: `${progress}%`, duration: 0.8, ease: "power3.out" });
  }, [progress]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  return (
    <>
      <div ref={backdrop} onClick={close} className="fixed inset-0 z-50 hidden bg-night/50 backdrop-blur-sm opacity-0" />
      <aside
        ref={panel}
        className="fixed right-0 top-0 z-50 hidden h-dvh w-full max-w-md translate-x-full bg-white shadow-2xl flex-col"
        style={{ display: "none" }}
        aria-label="Sepet"
        role="dialog"
        aria-modal="true"
        inert={!isOpen}
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div className="flex items-center gap-2">
              <ShoppingBag size={20} className="text-blue" />
              <h2 className="text-lg font-bold">Sepetim</h2>
              <span className="chip chip-blue">{count} ürün</span>
            </div>
            <button type="button" onClick={close} className="h-10 w-10 grid place-items-center rounded-full hover:bg-surface-2" aria-label="Kapat">
              <X size={20} />
            </button>
          </div>

          <div className="px-5 pt-4">
            <div className="flex justify-between text-xs mb-2">
              <span className="text-muted">
                {remaining > 0 ? <>Ücretsiz kargoya <b className="text-ink">{formatPrice(remaining)}</b> kaldı</> : <span className="text-green font-semibold">Ücretsiz kargo kazandınız 🎉</span>}
              </span>
              <span className="font-mono text-muted">{formatPrice(FREE_SHIPPING_THRESHOLD)}</span>
            </div>
            <div className="h-1.5 rounded-full bg-surface-2 overflow-hidden">
              <div ref={bar} className="h-full w-0 rounded-full bg-gradient-to-r from-blue to-blue-glow" />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
            {items.length === 0 && (
              <div className="py-16 text-center">
                <div className="mx-auto mb-4 h-16 w-16 rounded-full bg-blue-soft grid place-items-center text-blue"><ShoppingBag /></div>
                <p className="font-semibold">Sepetiniz boş</p>
                <p className="text-sm text-muted mt-1">Pillerinizi seçin, aynı gün kargolayalım.</p>
                <Link href="/urunler" onClick={close} className="btn btn-night mt-6">Ürünlere git</Link>
              </div>
            )}
            {items.map((i) => (
              <div key={i.product.sku} data-line className="flex gap-3 rounded-2xl border border-line p-3">
                <Link href={`/urunler/${i.product.slug}`} onClick={close} className="relative h-20 w-16 shrink-0 rounded-xl bg-surface-2 overflow-hidden">
                  <Image src={i.product.images.front.replace("-lg", "-sm")} alt={i.product.name} fill sizes="64px" className="object-contain p-1" />
                </Link>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold leading-tight truncate">{i.product.model} <span className="text-muted font-normal">· {i.product.packSize}&apos;li</span></p>
                      <p className="text-xs text-muted">{i.product.chemistry} {i.product.voltage}</p>
                    </div>
                    <button type="button" onClick={() => remove(i.product.sku)} className="text-muted hover:text-red" aria-label="Kaldır"><Trash2 size={16} /></button>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <QuantityStepper size="sm" value={i.quantity} max={i.product.maxQuantity ?? 99} onChange={(v) => setQuantity(i.product.sku, v)} />
                    <span className="font-bold tabular-nums">{formatPrice(i.product.price * i.quantity)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {items.length > 0 && (
            <div className="border-t border-line px-5 py-4 space-y-3 bg-surface-2/60">
              <div className="flex justify-between text-sm"><span className="text-muted">Ara toplam</span><span className="font-semibold">{formatPrice(subtotal)}</span></div>
              <div className="flex justify-between text-sm"><span className="text-muted">Kargo</span><span className="font-semibold">{shipping === 0 ? "Ücretsiz" : formatPrice(shipping)}</span></div>
              <div className="flex justify-between text-base pt-2 border-t border-line"><span className="font-semibold">Toplam</span><span className="font-bold text-lg">{formatPrice(subtotal + shipping)}</span></div>
              <Link href="/odeme" onClick={close} className="btn btn-primary w-full !py-4">
                Ödemeye Geç <ArrowRight size={18} />
              </Link>
              <p className="text-center text-[11px] text-muted">Kapıda nakit ve kart ile ödeme seçeneği mevcut</p>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
