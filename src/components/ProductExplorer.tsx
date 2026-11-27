"use client";
import { useDeferredValue, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Search, X } from "lucide-react";
import type { CategorySlug, Product } from "@/lib/types";
import { categories } from "@/data/categories";
import { duration, ease, spring } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { ProductCard } from "./ProductCard";
import { modelFromPrice, modelListed } from "@/lib/packs";

/** 1 for a model the store sells in no pack yet ("Yakında"), so it sorts last. */
const soon = (p: Product) => Number(!modelListed(p));

/** A mixed set names each of its voltages ("12V / 3V"): it shows under each matching voltage filter. */
const voltsOf = (p: Product) => p.voltage.split("/").map((v) => v.trim()).filter(Boolean);

type Sort = "featured" | "price-asc" | "price-desc" | "model";
type Family = "all" | CategorySlug;

const dot = { blue: "bg-blue", red: "bg-red", green: "bg-green" } as const;

function Chip({ active, onClick, children, id }: { active: boolean; onClick: () => void; children: React.ReactNode; id: string }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={cn("relative inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors", active ? "text-white" : "text-ink-2 hover:text-ink")}>
      {active && <motion.span layoutId={`chip-${id}`} className="absolute inset-0 rounded-full bg-ink" transition={spring.pop} />}
      {!active && <span className="absolute inset-0 rounded-full border border-line" />}
      <span className="relative inline-flex items-center gap-2">{children}</span>
    </button>
  );
}

/**
 * The shop. A sticky filter bar (search, family, voltage, sort) over an animated grid: filtering re-flows the
 * cards with layout animations instead of swapping the page, and cards rise into view as you scroll.
 * `products` holds one listing face per model (getCatalog), never the packs themselves.
 */
export function ProductExplorer({ products, initialCategory = "all", hideCategoryFilter = false }: { products: Product[]; initialCategory?: string; hideCategoryFilter?: boolean }) {
  const [q, setQ] = useState("");
  const [family, setFamily] = useState<Family>(initialCategory as Family);
  const [volt, setVolt] = useState("all");
  const [sort, setSort] = useState<Sort>("featured");
  const dq = useDeferredValue(q.trim().toLowerCase());

  // Filter chips come from the models only: a mixed set never adds a voltage of its own to a family (27A + CR2430 must not
  // put "3V" among the special alkaline sizes); it still shows under each chip that matches one of its voltages.
  const voltages = useMemo(() => {
    const models = products.filter((p) => !p.set);
    return Array.from(new Set((models.length ? models : products).flatMap(voltsOf)));
  }, [products]);

  const list = useMemo(() => {
    let r = products.filter((p) => (family === "all" || p.category === family) && (volt === "all" || voltsOf(p).includes(volt)));
    if (dq) r = r.filter((p) => [p.model, p.name, p.chemistry, ...p.equivalents, ...p.uses].some((s) => s.toLowerCase().includes(dq)));
    switch (sort) {
      // models that are not sold yet have no published price: they stay at the end whichever way prices run
      case "price-asc": return [...r].sort((a, b) => soon(a) - soon(b) || modelFromPrice(a) - modelFromPrice(b));
      case "price-desc": return [...r].sort((a, b) => soon(a) - soon(b) || modelFromPrice(b) - modelFromPrice(a));
      case "model": return [...r].sort((a, b) => a.model.localeCompare(b.model));
      default: return [...r].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
    }
  }, [products, family, volt, dq, sort]);

  const dirty = family !== (initialCategory as Family) || volt !== "all" || q !== "";

  return (
    <div>
      <div className="sticky top-16 z-30 -mx-4 border-b border-line bg-bg/95 px-4 py-4 sm:top-[72px] sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <label className="relative block lg:w-72">
            <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
            <input className="input !pl-11" placeholder="Pil kodu: CR2032, LR44, 23A…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Ürün ara" />
          </label>
          <div className="no-scrollbar -mx-1 flex items-center gap-1.5 overflow-x-auto px-1 lg:flex-1">
            {!hideCategoryFilter && (
              <div className="flex shrink-0 items-center gap-1.5" role="group" aria-label="Aile filtresi">
                <Chip id="family" active={family === "all"} onClick={() => setFamily("all")}>Tümü</Chip>
                {categories.map((c) => (
                  <Chip key={c.slug} id="family" active={family === c.slug} onClick={() => setFamily(c.slug)}>
                    <span className={cn("h-1.5 w-1.5 rounded-full", family === c.slug ? "bg-white" : dot[c.accent])} />
                    {c.shortName}
                  </Chip>
                ))}
              </div>
            )}
            {!hideCategoryFilter && <span className="mx-2 hidden h-5 w-px shrink-0 bg-line sm:block" />}
            <div className="flex shrink-0 items-center gap-1.5" role="group" aria-label="Voltaj filtresi">
              <Chip id="volt" active={volt === "all"} onClick={() => setVolt("all")}>Her voltaj</Chip>
              {voltages.map((v) => <Chip key={v} id="volt" active={volt === v} onClick={() => setVolt(v)}>{v}</Chip>)}
            </div>
          </div>
          <select className="input !w-auto lg:ml-auto" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sırala">
            <option value="featured">Öne çıkanlar</option>
            <option value="price-asc">Fiyat: artan</option>
            <option value="price-desc">Fiyat: azalan</option>
            <option value="model">Model adı</option>
          </select>
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between text-sm text-muted" aria-live="polite">
        <span><b className="tabular-nums text-ink">{list.length}</b> ürün</span>
        {dirty && (
          <button type="button" className="inline-flex items-center gap-1 hover:text-ink" onClick={() => { setQ(""); setFamily(initialCategory as Family); setVolt("all"); }}>
            <X size={14} /> Filtreleri temizle
          </button>
        )}
      </div>

      {list.length === 0 ? (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-6 rounded-3xl border border-line p-14 text-center">
          <p className="font-semibold">Sonuç bulunamadı</p>
          <p className="mt-1 text-sm text-muted">Eşdeğer kodla deneyin: LR44 → AG13, A23 → 23A, DL2032 → CR2032.</p>
        </motion.div>
      ) : (
        <motion.ul layout className="mt-6 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4" aria-label="Ürünler">
          <AnimatePresence mode="popLayout" initial={false}>
            {list.map((p, i) => (
              <motion.li
                key={p.sku}
                layout
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "0px 0px -6% 0px" }}
                exit={{ opacity: 0, scale: 0.96, transition: { duration: duration.fast } }}
                transition={{ duration: duration.slow, delay: (i % 4) * 0.05, ease: ease.out, layout: spring.sheet }}
              >
                <ProductCard product={p} priority={i < 4} />
              </motion.li>
            ))}
          </AnimatePresence>
        </motion.ul>
      )}
    </div>
  );
}
