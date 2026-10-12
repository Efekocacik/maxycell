"use client";
import Image from "next/image";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowUpRight } from "lucide-react";
import type { Product } from "@/lib/types";
import { categories } from "@/data/categories";
import { formatPrice, unitPrice } from "@/lib/format";
import { AddToCartButton } from "@/components/AddToCartButton";
import { GlassCard } from "./GlassCard";

function LuxeProductCard({ product, index }: { product: Product; index: number }) {
  const glow =
    product.category === "lityum-dugme"
      ? "from-blue/35"
      : product.category === "alkalin-dugme"
        ? "from-red/30"
        : "from-green/30";
  return (
    <motion.div
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-8% 0px" }}
      transition={{ duration: 0.8, delay: (index % 4) * 0.07, ease: [0.16, 1, 0.3, 1] }}
      className="h-full"
    >
      <GlassCard soft className="group flex h-full flex-col p-3">
        <Link href={`/urunler/${product.slug}`} className="relative block aspect-[4/5] overflow-hidden rounded-[1.25rem] bg-night-2">
          <div className={`absolute inset-0 bg-[radial-gradient(60%_55%_at_50%_60%,var(--tw-gradient-from),transparent)] ${glow}`} />
          <Image
            src={product.images.front.replace("-lg", "-md")}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-contain p-6 drop-shadow-[0_30px_40px_rgba(0,0,0,0.55)] transition-transform duration-700 ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-[1.05] group-hover:-rotate-1"
          />
          <span className="absolute left-3 top-3 glass-pill px-2.5 py-1 text-[10px] font-mono uppercase tracking-[0.18em] text-white/80">
            {product.chemistry} · {product.voltage}
          </span>
          <span className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white opacity-0 transition group-hover:opacity-100">
            <ArrowUpRight size={16} />
          </span>
        </Link>
        <div className="flex flex-1 flex-col gap-3 px-2 pb-2 pt-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Link href={`/urunler/${product.slug}`} className="serif text-2xl leading-none text-white">
                {product.model}
              </Link>
              <p className="mt-1.5 text-xs text-white/50">{product.packSize}&apos;li paket{product.equivalents[0] ? ` · ${product.equivalents[0]}` : ""}</p>
            </div>
            <div className="text-right">
              <p className="text-lg font-semibold text-white">{formatPrice(product.price)}</p>
              <p className="font-mono text-[10px] text-white/45">{formatPrice(unitPrice(product.price, product.packSize))} / adet</p>
            </div>
          </div>
          <div className="mt-auto">
            <AddToCartButton product={product} size="sm" className="w-full" />
          </div>
        </div>
      </GlassCard>
    </motion.div>
  );
}

/** Seçkin koleksiyon: featured products as glass cards, plus the three families. */
export function Collection({ products }: { products: Product[] }) {
  return (
    <section className="relative py-20 sm:py-28" aria-labelledby="seckin">
      <div className="container-x">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow">Seçkin koleksiyon</p>
            <h2 id="seckin" className="serif mt-3 text-4xl font-medium text-white sm:text-6xl">
              En çok tercih edilen <span className="text-gold italic">sekiz</span>.
            </h2>
          </div>
          <Link href="/urunler" className="btn btn-glass">
            Tüm ürünler <ArrowUpRight size={16} />
          </Link>
        </div>

        <ul className="mt-8 flex flex-wrap gap-2" aria-label="Aileler">
          {categories.map((c) => (
            <li key={c.slug}>
              <Link href={`/kategori/${c.slug}`} className="glass-pill inline-flex items-center gap-2 px-4 py-2 text-sm text-white/80 transition hover:text-white">
                <span className={`h-1.5 w-1.5 rounded-full ${c.accent === "blue" ? "bg-blue-glow" : c.accent === "red" ? "bg-red" : "bg-green"}`} />
                {c.name} <span className="font-mono text-[10px] text-white/45">{c.voltage}</span>
              </Link>
            </li>
          ))}
        </ul>

        <div className="mt-10 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {products.map((p, i) => (
            <LuxeProductCard key={p.sku} product={p} index={i} />
          ))}
        </div>
      </div>
    </section>
  );
}
