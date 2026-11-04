"use client";
import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/lib/types";
import { familyTint } from "@/lib/family";
import { formatPrice, unitPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AddToCartButton } from "./AddToCartButton";

/**
 * Catalogue card. The photo sits on a soft family tint; hover zoom is a CSS transform. The photo wrapper carries
 * data-vt-image so the route transition can glide it into the product page gallery.
 */
export function ProductCard({ product, priority = false }: { product: Product; priority?: boolean }) {
  const tint = familyTint[product.category];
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
        {!product.inStock && <span className={cn("chip absolute right-3 top-3", !product.comingSoon && "!text-red")}>{product.comingSoon ? "Yakında" : "Stokta yok"}</span>}
      </Link>
      <div className="mt-4 flex flex-1 flex-col">
        <div className="flex items-start justify-between gap-3">
          <Link href={`/urunler/${product.slug}`} className="min-w-0">
            <h3 className="text-xl font-semibold leading-tight tracking-tight">{product.model}</h3>
            <p className="mt-0.5 truncate text-sm text-muted">{product.chemistry} · {product.packSize}&apos;li{product.equivalents[0] ? ` · ${product.equivalents[0]}` : ""}</p>
          </Link>
          {/* No price while the store has no product for it: the figure would be a placeholder. */}
          {!product.comingSoon && (
            <div className="text-right">
              <p className="font-semibold tabular-nums">{formatPrice(product.price)}</p>
              <p className="font-mono text-[10px] text-muted">{formatPrice(unitPrice(product.price, product.packSize))}/adet</p>
            </div>
          )}
        </div>
        <AddToCartButton product={product} size="sm" className="mt-4 w-full" openDrawer={false} />
      </div>
    </article>
  );
}
