"use client";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { motion } from "motion/react";
import { ArrowUpRight, Filter, X } from "lucide-react";
import type { CategorySlug, Product } from "@/lib/types";
import { categories } from "@/data/categories";
import { formatPrice, unitPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AddToCartButton } from "@/components/AddToCartButton";
import { ThreeDPhotoCarousel, type CarouselItem } from "@/components/ui/3d-carousel";
import { GlassCard } from "./GlassCard";

type Family = "all" | CategorySlug;

const families: { id: Family; label: string; dot?: string }[] = [
  { id: "all", label: "Tümü" },
  { id: "lityum-dugme", label: "Lityum CR", dot: "bg-blue-glow" },
  { id: "alkalin-dugme", label: "Alkalin AG", dot: "bg-red" },
  { id: "ozel-alkalin", label: "Özel boy", dot: "bg-green" },
];

const pill = (active: boolean) =>
  cn(
    "glass-pill inline-flex items-center gap-2 px-4 py-2 text-sm transition",
    active ? "!bg-white/18 text-white ring-1 ring-gold/70" : "text-white/70 hover:text-white",
  );

/**
 * Koleksiyon: family / voltage filters, a model selector strip, the 3D carousel
 * and a compact catalogue of brand-forward thumbnails. Every surface selects the
 * same product, so the carousel, the selector and the detail panel stay in step.
 */
export function CollectionExplorer({ products }: { products: Product[] }) {
  const [family, setFamily] = useState<Family>("all");
  const [voltage, setVoltage] = useState<string>("all");
  const [activeId, setActiveId] = useState<string>(products[0]?.slug ?? "");

  const voltages = useMemo(() => Array.from(new Set(products.map((p) => p.voltage))), [products]);
  const list = useMemo(
    () => products.filter((p) => (family === "all" || p.category === family) && (voltage === "all" || p.voltage === voltage)),
    [products, family, voltage],
  );

  // Derived, not synced: a filter that hides the chosen model simply falls back to the first match.
  const active = list.find((p) => p.slug === activeId) ?? list[0];
  const items: CarouselItem[] = useMemo(
    () => list.map((p) => ({ id: p.slug, image: `/carousel/${p.slug}.webp`, title: p.model, subtitle: `${p.chemistry} · ${p.voltage}` })),
    [list],
  );
  const onActiveChange = useCallback((item: CarouselItem) => setActiveId(item.id), []);
  const bySlug = useMemo(() => new Map(products.map((p) => [p.slug, p])), [products]);

  return (
    <section id="koleksiyon" className="relative py-20 sm:py-28" aria-labelledby="koleksiyon-baslik">
      <div className="container-x">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-10% 0px" }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between"
        >
          <div>
            <p className="eyebrow">Koleksiyon</p>
            <h2 id="koleksiyon-baslik" className="serif mt-3 text-4xl font-medium text-white sm:text-6xl">
              Pilinizi <span className="text-gold italic">seçin</span>.
            </h2>
            <p className="mt-3 max-w-xl text-white/60">Aileyi ve voltajı süzün, üstteki listeden modeli seçin; karusel öne getirir, sürükleyerek de gezebilirsiniz.</p>
          </div>
          <nav aria-label="Aileler" className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <Link key={c.slug} href={`/kategori/${c.slug}`} className="glass-pill inline-flex items-center gap-2 px-4 py-2 text-sm text-white/80 transition hover:text-white">
                <span className={cn("h-1.5 w-1.5 rounded-full", c.accent === "blue" ? "bg-blue-glow" : c.accent === "red" ? "bg-red" : "bg-green")} />
                {c.name}
                <ArrowUpRight size={12} className="text-white/50" />
              </Link>
            ))}
          </nav>
        </motion.div>

        {/* Filters */}
        <div className="mt-8 flex flex-wrap items-center gap-2" role="group" aria-label="Aile filtresi">
          <span className="mr-1 inline-flex items-center gap-1 text-xs font-mono uppercase tracking-[0.2em] text-white/45"><Filter size={12} /> Aile</span>
          <span className="order-last ml-auto font-mono text-xs uppercase tracking-[0.2em] text-white/45">{list.length} / {products.length} model</span>
          {families.map((f) => (
            <button key={f.id} type="button" aria-pressed={family === f.id} onClick={() => setFamily(f.id)} className={pill(family === f.id)}>
              {f.dot && <span className={cn("h-1.5 w-1.5 rounded-full", f.dot)} />}
              {f.label}
            </button>
          ))}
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

        {/* Model selector */}
        <div className="no-scrollbar mt-6 -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" role="tablist" aria-label="Model seçimi">
          {list.map((p) => {
            const on = p.slug === active?.slug;
            return (
              <button
                key={p.slug}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setActiveId(p.slug)}
                className={cn(
                  "shrink-0 rounded-full border px-3.5 py-2 font-mono text-xs tracking-wider transition",
                  on ? "border-gold/70 bg-gold/15 text-gold-2" : "border-white/12 bg-white/5 text-white/70 hover:border-white/30 hover:text-white",
                )}
              >
                {p.model}
              </button>
            );
          })}
        </div>

        {/* 3D carousel */}
        {list.length > 0 ? (
          <div className="mt-4 rounded-[2rem] border border-white/8 bg-gradient-to-b from-white/[0.03] to-transparent">
            <ThreeDPhotoCarousel
              items={items}
              activeId={active?.slug}
              onActiveChange={onActiveChange}
              height="clamp(300px, 46vh, 460px)"
              renderDetail={(item, close) => {
                const p = bySlug.get(item.id);
                if (!p) return null;
                return <DetailCard product={p} item={item} close={close} />;
              }}
            />
          </div>
        ) : (
          <div className="mt-6 rounded-3xl border border-white/10 p-12 text-center text-white/60">Bu filtreyle eşleşen model yok.</div>
        )}

        {/* Active product panel */}
        {active && (
          <motion.div key={active.slug} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }} className="mt-6">
            <GlassCard className="grid gap-6 p-5 sm:grid-cols-[14rem_1fr] sm:items-center sm:p-6">
              <div className="relative aspect-[16/10] overflow-hidden rounded-2xl ring-1 ring-white/10">
                <Image src={`/brand/${active.slug}.webp`} alt={`${active.name} ambalaj başlığı`} fill sizes="224px" className="object-cover" />
              </div>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="eyebrow !text-white/55">{active.chemistry} · {active.voltage} · {active.packSize}&apos;li</p>
                  <p className="serif mt-1 text-4xl text-white">{active.model}</p>
                  {active.equivalents.length > 0 && <p className="mt-1 text-xs text-white/50">Eşdeğer: {active.equivalents.slice(0, 4).join(" · ")}</p>}
                  <p className="mt-2 text-sm text-white/65">{active.spec.capacityMah} mAh · {active.spec.diameterMm} × {active.spec.heightMm} mm · {active.spec.tempRange}</p>
                </div>
                <div className="flex flex-col items-start gap-3 sm:items-end">
                  <div className="sm:text-right">
                    <p className="text-2xl font-semibold text-white">{formatPrice(active.price)}</p>
                    <p className="font-mono text-[10px] text-white/45">{formatPrice(unitPrice(active.price, active.packSize))} / adet</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <AddToCartButton product={active} size="sm" />
                    <Link href={`/urunler/${active.slug}`} className="btn btn-glass !py-2.5 !px-4 text-sm">İncele <ArrowUpRight size={14} /></Link>
                  </div>
                </div>
              </div>
            </GlassCard>
          </motion.div>
        )}

        {/* Compact catalogue */}
        <ul className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6" aria-label="Katalog">
          {list.map((p, i) => {
            const on = p.slug === active?.slug;
            return (
              <motion.li
                key={p.slug}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-5% 0px" }}
                transition={{ duration: 0.6, delay: (i % 6) * 0.05, ease: [0.16, 1, 0.3, 1] }}
                className={cn("glass glass-soft !rounded-2xl p-2 transition", on && "ring-1 ring-gold/70")}
              >
                <button type="button" onClick={() => setActiveId(p.slug)} className="block w-full text-left" aria-label={`${p.model} seç`}>
                  <span className="relative block aspect-[16/10] overflow-hidden rounded-xl ring-1 ring-white/10">
                    <Image src={`/brand/${p.slug}.webp`} alt={`${p.name} ambalaj başlığı`} fill sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 16vw" className="object-cover transition-transform duration-500 group-hover:scale-105" />
                  </span>
                  <span className="mt-2 flex items-baseline justify-between gap-2 px-1">
                    <span className="serif text-lg text-white">{p.model}</span>
                    <span className="text-sm font-semibold text-white/90">{formatPrice(p.price)}</span>
                  </span>
                  <span className="block px-1 font-mono text-[10px] uppercase tracking-wider text-white/45">{p.chemistry} · {p.voltage} · {p.packSize}&apos;li</span>
                </button>
                <div className="mt-2 px-1 pb-1">
                  <AddToCartButton product={p} size="sm" className="w-full !py-2 text-xs" openDrawer={false} />
                </div>
              </motion.li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

function DetailCard({ product, item, close }: { product: Product; item: CarouselItem; close: () => void }) {
  return (
    <GlassCard className="grid gap-6 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:p-6">
      <div className="relative aspect-square overflow-hidden rounded-2xl">
        <motion.img layoutId={`img-${item.id}`} src={item.image} alt={product.name} className="h-full w-full object-cover" />
      </div>
      <div className="flex flex-col">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="eyebrow !text-white/55">{product.chemistry} · {product.voltage}</p>
            <p className="serif mt-1 text-4xl text-white">{product.model}</p>
          </div>
          <button type="button" onClick={close} className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20" aria-label="Kapat"><X size={18} /></button>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-white/65">{product.description}</p>
        <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
          {[["Kapasite", `${product.spec.capacityMah} mAh`], ["Ölçü", `${product.spec.diameterMm} × ${product.spec.heightMm} mm`], ["Paket", `${product.packSize} adet`], ["Sıcaklık", product.spec.tempRange]].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-white/5 px-3 py-2"><dt className="font-mono text-[10px] uppercase tracking-wider text-white/45">{k}</dt><dd className="text-white/85">{v}</dd></div>
          ))}
        </dl>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-6">
          <div>
            <p className="text-2xl font-semibold text-white">{formatPrice(product.price)}</p>
            <p className="font-mono text-[10px] text-white/45">{formatPrice(unitPrice(product.price, product.packSize))} / adet</p>
          </div>
          <div className="flex items-center gap-2">
            <AddToCartButton product={product} size="sm" />
            <Link href={`/urunler/${product.slug}`} className="btn btn-glass !py-2.5 !px-4 text-sm">Ürün sayfası</Link>
          </div>
        </div>
      </div>
    </GlassCard>
  );
}
