"use client";
import { useState } from "react";
import type { Product } from "@/lib/types";
import { AddToCartButton } from "./AddToCartButton";
import { QuantityStepper } from "./QuantityStepper";
import { Price } from "./Price";
import { formatPrice } from "@/lib/format";

export function ProductPurchase({ product }: { product: Product }) {
  const [qty, setQty] = useState(1);
  return (
    <div id="buy-box" className="card p-5 sm:p-6">
      <Price price={product.price} compareAt={product.compareAtPrice} packSize={product.packSize} size="lg" />
      <p className="mt-1 text-xs text-muted">KDV dahil · {product.packSize} adet pil / paket</p>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <QuantityStepper value={qty} onChange={setQty} max={product.maxQuantity ?? 99} />
        <AddToCartButton product={product} quantity={qty} pulse className="flex-1 min-w-[12rem]" />
      </div>
      <div className="mt-4 flex items-center justify-between text-sm">
        <span className="text-muted">Toplam</span>
        <span className="font-bold tabular-nums">{formatPrice(product.price * qty)}</span>
      </div>
      <ul className="mt-5 grid gap-2 border-t border-line pt-4 text-sm text-ink-2">
        <li className="flex items-center gap-2"><span className="status-dot" /> {product.inStock ? (product.maxQuantity && product.maxQuantity <= 5 ? `Son ${product.maxQuantity} paket · aynı gün kargo` : "Stokta · aynı gün kargo") : "Stokta yok"}</li>
        <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-blue" /> Kapıda nakit / kart ile ödeme</li>
        <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-blue" /> 500 ₺ üzeri ücretsiz kargo · 14 gün iade</li>
      </ul>
    </div>
  );
}
