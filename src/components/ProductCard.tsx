"use client";
import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/lib/types";
import { Price } from "./Price";
import { CategoryChip } from "./CategoryChip";
import { AddToCartButton } from "./AddToCartButton";

/** Catalogue card: hover lift and image zoom are CSS transforms (compositor only). */
export function ProductCard({ product, priority = false }: { product: Product; priority?: boolean }) {
  return (
    <div className="card group relative flex flex-col overflow-hidden transition-[transform,border-color] duration-300 ease-out hover:-translate-y-1 hover:border-white/25">
      <Link href={`/urunler/${product.slug}`} className="relative block aspect-[4/5] overflow-hidden bg-surface-2">
        <Image
          src={product.images.front}
          alt={product.name}
          fill
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          className="object-contain p-5 transition-transform duration-500 ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-[1.04] sm:p-7"
          priority={priority}
        />
        <div className="absolute left-3 top-3 flex gap-1.5">
          <CategoryChip slug={product.category} chemistry={product.chemistry} />
        </div>
        <span className="chip absolute right-3 top-3 !bg-black/50">{product.voltage}</span>
      </Link>
      <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
        <Link href={`/urunler/${product.slug}`} className="block">
          <h3 className="text-lg font-bold leading-tight tracking-tight">{product.model}</h3>
          <p className="mt-0.5 text-sm text-muted">{product.chemistry} · {product.packSize}&apos;li paket{product.equivalents[0] ? ` · ${product.equivalents[0]}` : ""}</p>
        </Link>
        <div className="mt-auto flex flex-col gap-3">
          <Price price={product.price} compareAt={product.compareAtPrice} packSize={product.packSize} size="sm" />
          <AddToCartButton product={product} size="sm" className="w-full" openDrawer={false} />
        </div>
      </div>
    </div>
  );
}
