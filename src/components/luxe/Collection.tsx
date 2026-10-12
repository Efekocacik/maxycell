"use client";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { ArrowUpRight, Filter, X } from "lucide-react";
import type { CategorySlug, Product } from "@/lib/types";
import { categories } from "@/data/categories";
import { formatPrice, unitPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AddToCartButton } from "@/components/AddToCartButton";

type Family = "all" | CategorySlug;

const families: { id: Family; label: string; dot?: string }[] = [
  { id: "all", label: "Tümü" },
  { id: "lityum-dugme", label: "Lityum CR", dot: "bg-blue-glow" },
  { id: "alkalin-dugme", label: "Alkalin AG", dot: "bg-red" },
  { id: "ozel-alkalin", label: "Özel boy", dot: "bg-green" },
];

const pill = (active: boolean) =>
  cn(
    "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition-colors",
    active ? "border-gold/70 bg-white/12 text-white" : "border-white/12 bg-white/5 text-white/70 hover:border-white/30 hover:text-white",
  );

const ease = [0.16, 1, 0.3, 1] as const;

function LuxeProductCard({ product, index, selected, onSelect }: { product: Product; index: number; selected: boolean; onSelect: () => void }) {
  const glow =
    product.category === "lityum-dugme" ? "from-blue/35" : product.category === "alkalin-dugme" ? "from-red/30" : "from-green/30";
  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 10 }}
      transition={{ duration: 0.45, delay: Math.min(index, 7) * 0.04, ease }}
      className="h-full"
      id={`urun-${product.slug}`}
    >
      <div
        className={cn(
          "glass-flat group flex h-full flex-col p-3 transition-[border-color,box-shadow] duration-300",
          selected && "border-gold/70 shadow-[0_0_0_1px_rgba(212,179,106,0.5)]",
        )}
      >
        <Link href={`/urunler/${product.slug}`} onClick={onSelect} className="relative block aspect-[4/5] overflow-hidden rounded-[1.25rem] bg-night-2">
          <div className={`absolute inset-0 bg-[radial-gradient(60%_55%_at_50%_60%,var(--tw-gradient-from),transparent)] ${glow}`} />
          <Image
            src={product.images.front.replace("-lg", "-md")}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-contain p-6 drop-shadow-[0_24px_30px_rgba(0,0,0,0.5)] transition-transform duration-500 ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-[1.04]"
          />
          <span className="absolute left-3 top-3 rounded-full border border-white/12 bg-night/60 px-2.5 py-1 text-[10px] font-mono uppercase tracking-[0.18em] text-white/80">
            {product.chemistry} · {product.voltage}
          </span>
          <span className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white opacity-0 transition-opacity group-hover:opacity-100">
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
      </div>
    </motion.div>
  );
}

/**
 * Koleksiyon: family / voltage filters and a model strip on top, then the glass
 * product cards. Picking a model highlights its card and brings it into view.
 */
export function Collection({ products }: { products: Product[] }) {
  const [family, setFamily] = useState<Family>("all");
  const [voltage, setVoltage] = useState("all");
  const [selected, setSelected] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const voltages = useMemo(() => Array.from(new Set(products.map((p) => p.voltage))), [products]);
  const list = useMemo(
    () => products.filter((p) => (family === "all" || p.category === family) && (voltage === "all" || p.voltage === voltage)),
    [products, family, voltage],
  );

  const pick = (slug: string) => {
    setSelected(slug);
    const el = document.getElementById(`urun-${slug}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <section id="koleksiyon" className="relative py-20 sm:py-28" aria-labelledby="koleksiyon-baslik">
      <div className="container-x">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-10% 0px" }}
          transition={{ duration: 0.7, ease }}
          className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between"
        >
          <div className="max-w-2xl">
            <p className="eyebrow">Koleksiyon</p>
            <h2 id="koleksiyon-baslik" className="serif mt-3 text-4xl font-medium text-white sm:text-6xl">
              Pilinizi <span className="text-gold italic">seçin</span>.
            </h2>
            <p className="mt-3 text-white/60">Aileyi ve voltajı süzün, üstteki listeden modeli seçin; kart öne çıkar.</p>
          </div>
          <nav aria-label="Aileler" className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <Link key={c.slug} href={`/kategori/${c.slug}`} className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/5 px-4 py-2 text-sm text-white/80 transition-colors hover:border-white/30 hover:text-white">
                <span className={cn("h-1.5 w-1.5 rounded-full", c.accent === "blue" ? "bg-blue-glow" : c.accent === "red" ? "bg-red" : "bg-green")} />
                {c.name}
                <ArrowUpRight size={12} className="text-white/50" />
              </Link>
            ))}
          </nav>
        </motion.div>

        <div className="mt-8 flex flex-wrap items-center gap-2" role="group" aria-label="Aile filtresi">
          <span className="mr-1 inline-flex items-center gap-1 text-xs font-mono uppercase tracking-[0.2em] text-white/45"><Filter size={12} /> Aile</span>
          {families.map((f) => (
            <button key={f.id} type="button" aria-pressed={family === f.id} onClick={() => setFamily(f.id)} className={pill(family === f.id)}>
              {f.dot && <span className={cn("h-1.5 w-1.5 rounded-full", f.dot)} />}
              {f.label}
            </button>
          ))}
          <span className="order-last ml-auto font-mono text-xs uppercase tracking-[0.2em] text-white/45">{list.length} / {products.length} model</span>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Voltaj filtresi">
          <span className="mr-1 text-xs font-mono uppercase tracking-[0.2em] text-white/45">Voltaj</span>
          <button type="button" aria-pressed={voltage === "all"} onClick={() => setVoltage("all")} className={pill(voltage === "all")}>Tümü</button>
          {voltages.map((v) => (
            <button key={v} type="button" aria-pressed={voltage === v} onClick={() => setVoltage(v)} className={pill(voltage === v)}>{v}</button>
          ))}
          {(family !== "all" || voltage !== "all") && (
            <button type="button" onClick={() => { setFamily("all"); setVoltage("all"); }} className="ml-1 inline-flex items-center gap-1 text-xs text-white/55 hover:text-white">
              <X size={12} /> Temizle
            </button>
          )}
        </div>

        <div className="no-scrollbar mt-6 -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" role="tablist" aria-label="Model seçimi">
          {list.map((p) => {
            const on = p.slug === selected;
            return (
              <button
                key={p.slug}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => pick(p.slug)}
                className={cn(
                  "shrink-0 rounded-full border px-3.5 py-2 font-mono text-xs tracking-wider transition-colors",
                  on ? "border-gold/70 bg-gold/15 text-gold-2" : "border-white/12 bg-white/5 text-white/70 hover:border-white/30 hover:text-white",
                )}
              >
                {p.model}
              </button>
            );
          })}
        </div>

        {list.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-white/10 p-12 text-center text-white/60">Bu filtreyle eşleşen model yok.</div>
        ) : (
          <motion.div layout ref={gridRef} className="mt-8 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4" aria-label="Ürünler">
            {list.map((p, i) => (
              <LuxeProductCard key={p.sku} product={p} index={i} selected={p.slug === selected} onSelect={() => setSelected(p.slug)} />
            ))}
          </motion.div>
        )}
      </div>
    </section>
  );
}
