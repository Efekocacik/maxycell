"use client";
import { useState } from "react";
import Link from "next/link";
import type { Product } from "@/lib/types";
import { AddToCartButton } from "./AddToCartButton";
import { QuantityStepper } from "./QuantityStepper";
import { Price } from "./Price";
import { formatPrice } from "@/lib/format";
import { DISPATCH_SHORT, FREE_SHIPPING_THRESHOLD } from "@/lib/shipping";
import { PackSelector, WithPack } from "./PackSelector";

/**
 * Buy box of a model page. `options` are the model's packs ordered by cards (a single entry for the special sizes):
 * the selected one (`?kart=N`, see WithPack) sets the price, the stock line and what "Sepete Ekle" adds.
 */
export function ProductPurchase({ options }: { options: Product[] }) {
  return <WithPack options={options}>{(selected) => <PurchaseBox options={options} product={selected} />}</WithPack>;
}

function PurchaseBox({ options, product }: { options: Product[]; product: Product }) {
  const [wanted, setQty] = useState(1);
  // Kept across pack changes (the box is not remounted, so keyboard focus stays in the selector), within the pack's limit.
  const qty = Math.min(wanted, product.maxQuantity ?? 99);
  const packs = options.length > 1;

  // The store has no product for this model in any pack yet: no price, no quantity, nothing to buy (the figure would be a placeholder).
  if (options.every((o) => o.comingSoon)) {
    return (
      <div id="buy-box" className="card p-5 sm:p-6">
        <p className="text-2xl font-bold tracking-tight">Yakında</p>
        <p className="mt-2 text-sm leading-relaxed text-ink-2">{product.model} henüz satışta değil. Satışa açıldığında bu sayfadan sipariş verebilirsiniz.</p>
        <AddToCartButton product={product} className="mt-5 w-full" />
        <p className="mt-4 text-sm text-muted">Bu arada <Link href="/urunler" className="font-medium text-blue-glow">satıştaki modellere</Link> göz atabilirsiniz.</p>
      </div>
    );
  }

  return (
    <div id="buy-box" className="card p-5 sm:p-6">
      {packs && (
        <div className="mb-5">
          <p className="mb-2 text-sm font-semibold">Paket seçin <span className="font-normal text-muted">· kart başına {product.piecesPerCard} adet</span></p>
          <PackSelector options={options} selected={product} />
        </div>
      )}
      {/* A set whose piece count nobody has confirmed shows no count and no per-piece price. */}
      <Price price={product.price} compareAt={product.compareAtPrice} packSize={product.countUnknown ? undefined : product.packSize} size="lg" />
      <p className="mt-1 text-xs text-muted">KDV dahil · {packs ? `${product.cards} kart, ${product.packSize} adet pil` : product.countUnknown ? "karışık set" : `${product.packSize} adet pil / paket`}</p>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <QuantityStepper value={qty} onChange={setQty} max={product.maxQuantity ?? 99} />
        <AddToCartButton product={product} quantity={qty} pulse className="flex-1 min-w-[12rem]" />
      </div>
      <div className="mt-4 flex items-center justify-between text-sm">
        <span className="text-muted">Toplam</span>
        <span className="font-bold tabular-nums">{formatPrice(product.price * qty)}</span>
      </div>
      <ul className="mt-5 grid gap-2 border-t border-line pt-4 text-sm text-ink-2">
        {/* The dispatch promise has one wording for the whole site (lib/shipping.ts), conditional on stock. */}
        <li className="flex items-center gap-2"><span className="status-dot" /> {product.inStock ? `${product.maxQuantity && product.maxQuantity <= 5 ? `Son ${product.maxQuantity} paket` : "Stokta"} · ${DISPATCH_SHORT.replace(/^Stoktaki ürünlerde /, "")}` : "Stokta yok"}</li>
        <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-blue" /> Kapıda nakit / kart ile ödeme</li>
        <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-blue" /> {FREE_SHIPPING_THRESHOLD > 0 ? `${formatPrice(FREE_SHIPPING_THRESHOLD)} üzeri ücretsiz kargo` : "Kargo ücreti ödeme adımında net görünür"} · 14 gün iade</li>
      </ul>
    </div>
  );
}
