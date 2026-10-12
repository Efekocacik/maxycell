"use client";
import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { gsap } from "@/lib/gsap";
import type { Product } from "@/lib/types";
import { Price } from "./Price";
import { CategoryChip } from "./CategoryChip";
import { AddToCartButton } from "./AddToCartButton";

export function ProductCard({ product, priority = false }: { product: Product; priority?: boolean }) {
  const img = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);

  const onMove = (e: React.MouseEvent) => {
    const el = card.current;
    if (!el || window.matchMedia("(hover: none)").matches) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    gsap.to(img.current, { x: x * 14, y: y * 14, rotate: x * 3, duration: 0.5, ease: "power2.out" });
  };
  const onLeave = () => gsap.to(img.current, { x: 0, y: 0, rotate: 0, duration: 0.7, ease: "elastic.out(1, 0.5)" });

  return (
    <div
      ref={card}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      className="card group relative flex flex-col overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-lift hover:border-blue-glow/60"
    >
      <Link href={`/urunler/${product.slug}`} className="relative block aspect-[4/5] bg-gradient-to-b from-surface-2 to-white overflow-hidden">
        <div className="absolute inset-0 grid-bg opacity-60" />
        <div ref={img} className="absolute inset-6 sm:inset-8">
          <Image
            src={product.images.front}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-contain drop-shadow-[0_18px_30px_rgba(11,19,36,0.18)] transition-transform duration-500 group-hover:scale-[1.04]"
            priority={priority}
          />
        </div>
        <div className="absolute left-3 top-3 flex gap-1.5">
          <CategoryChip slug={product.category} chemistry={product.chemistry} />
        </div>
        <span className="absolute right-3 top-3 chip !bg-ink !text-white !border-transparent">{product.voltage}</span>
      </Link>
      <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
        <div>
          <Link href={`/urunler/${product.slug}`} className="block">
            <h3 className="text-lg font-bold tracking-tight leading-tight">{product.model}</h3>
            <p className="text-sm text-muted mt-0.5">{product.chemistry} · {product.packSize}&apos;li paket{product.equivalents[0] ? ` · ${product.equivalents[0]}` : ""}</p>
          </Link>
        </div>
        <div className="mt-auto flex flex-col gap-3">
          <Price price={product.price} compareAt={product.compareAtPrice} packSize={product.packSize} size="sm" />
          <AddToCartButton product={product} size="sm" className="w-full" />
        </div>
      </div>
    </div>
  );
}
