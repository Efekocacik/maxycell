"use client";
import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/lib/types";
import { familyTint } from "@/lib/family";
import { formatPrice, unitPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { listingPrice, modelInStock, modelListed, withSuffix } from "@/lib/packs";
import { AddToCartButton } from "./AddToCartButton";

/**
 * Catalogue card. The photo sits on a soft family tint; hover zoom is a CSS transform. The photo wrapper carries
 * data-vt-image so the route transition can glide it into the product page gallery.
 *
 * One card per model: `product` is the model's single card, `packInfo` (when the model comes in 1–5 cards) gives the
 * "from" price and whether any pack can be bought. The button adds the single card; when only bigger packs are in
 * stock it leads to the model page instead, where the pack is chosen.
 */
export function ProductCard({ product, priority = false }: { product: Product; priority?: boolean }) {
  const tint = familyTint[product.category];
  const listed = modelListed(product);
  const buyable = modelInStock(product);
  // A model offered in 1–5 cards is described per card; its price is the cheapest option that can be bought.
  const packs = (product.packInfo?.options ?? 1) > 1;
  const shown = listingPrice(product);
  // What one option holds: the card size for a pack model, the set's count (none while unconfirmed), else the pack size.
  // A set names its contents in the title already: its first "equivalent" would read as another code for it.
  const holds = packs
    ? `${withSuffix(product.piecesPerCard ?? product.packSize)} kart`
    : product.set
      ? product.countUnknown ? "karışık set" : `${withSuffix(product.packSize)} set`
      : withSuffix(product.packSize);
  const code = product.set ? undefined : product.equivalents[0];
  return (
    <article data-vt-product className="group flex h-full flex-col">
      <Link href={`/urunler/${product.slug}`} className={cn("relative block aspect-[4/5] overflow-hidden rounded-3xl", tint.cls)}>
        <div data-vt-image className="absolute inset-5 sm:inset-7">
          <Image
            src={product.images.front}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-contain drop-shadow-[0_16px_18px_rgba(12,16,24,0.15)] transition-transform duration-500 ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-[1.05]"
            priority={priority}
          />
        </div>
        <span className="chip absolute bottom-3 left-3">{product.voltage}</span>
        {/* Top row: a drawn stand-in says so (the label drawn on the card is unreadable at this size; the voltage chip
            holds the bottom), the stock state sits on the right. On a narrow card the two wrap instead of overlapping. */}
        {(product.representativeImage || !buyable) && (
          <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-1.5">
            {product.representativeImage ? (
              <span className="chip !px-2 !py-0.5 !text-[10px]" data-testid="representative-badge">Temsili görsel</span>
            ) : <span />}
            {!buyable && <span className={cn("chip ml-auto", listed && "!text-red")}>{listed ? "Stokta yok" : "Yakında"}</span>}
          </div>
        )}
      </Link>
      <div className="mt-4 flex flex-1 flex-col">
        <div className="flex items-start justify-between gap-3">
          <Link href={`/urunler/${product.slug}`} className="min-w-0">
            <h3 className="text-xl font-semibold leading-tight tracking-tight">{product.model}</h3>
            <p className="mt-0.5 truncate text-sm text-muted">{product.chemistry} · {holds}{code ? ` · ${code}` : ""}</p>
          </Link>
          {/* No price while the store has no product for it: the figure would be a placeholder. */}
          {listed && (shown.from ? (
            <div className="text-right">
              <p className="font-semibold tabular-nums">{formatPrice(shown.price)}<span className="font-normal text-muted">&apos;den</span></p>
              <p className="font-mono text-[10px] text-muted">{shown.options} seçenek</p>
            </div>
          ) : (
            <div className="text-right">
              <p className="font-semibold tabular-nums">{formatPrice(shown.price)}</p>
              {!product.countUnknown && <p className="font-mono text-[10px] text-muted">{formatPrice(unitPrice(shown.price, product.packSize))}/adet</p>}
            </div>
          ))}
        </div>
        {buyable && !(product.inStock && !product.comingSoon) ? (
          <Link href={`/urunler/${product.slug}`} className="btn btn-primary mt-4 w-full !px-4 !py-2.5 text-sm">Paket seç</Link>
        ) : (
          <AddToCartButton product={product} size="sm" className="mt-4 w-full" openDrawer={false} />
        )}
      </div>
    </article>
  );
}
