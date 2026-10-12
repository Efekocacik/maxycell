"use client";
import { useMemo, useState, useDeferredValue } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import type { Product } from "@/lib/types";
import { categories } from "@/data/categories";
import { ProductCard } from "./ProductCard";
import { Reveal } from "./Reveal";

type Sort = "featured" | "price-asc" | "price-desc" | "model";

export function ProductExplorer({ products, initialCategory = "all", hideCategoryFilter = false }: { products: Product[]; initialCategory?: string; hideCategoryFilter?: boolean }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState(initialCategory);
  const [volt, setVolt] = useState("all");
  const [sort, setSort] = useState<Sort>("featured");
  const dq = useDeferredValue(q.trim().toLowerCase());

  const voltages = useMemo(() => Array.from(new Set(products.map((p) => p.voltage))), [products]);

  const list = useMemo(() => {
    let r = products.filter((p) => (cat === "all" || p.category === cat) && (volt === "all" || p.voltage === volt));
    if (dq) {
      r = r.filter((p) =>
        [p.model, p.name, p.chemistry, ...p.equivalents, ...p.uses].some((s) => s.toLowerCase().includes(dq)),
      );
    }
    switch (sort) {
      case "price-asc": r = [...r].sort((a, b) => a.price - b.price); break;
      case "price-desc": r = [...r].sort((a, b) => b.price - a.price); break;
      case "model": r = [...r].sort((a, b) => a.model.localeCompare(b.model)); break;
      default: r = [...r].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
    }
    return r;
  }, [products, cat, volt, dq, sort]);

  return (
    <div>
      <div className="card flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input
            className="input !pl-11"
            placeholder="Pil kodu ara: CR2032, LR44, 23A, saat pili…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Ürün ara"
          />
        </label>
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {!hideCategoryFilter && (
            <select className="input !w-auto !py-3" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Kategori">
              <option value="all">Tüm kategoriler</option>
              {categories.map((c) => <option key={c.slug} value={c.slug}>{c.shortName}</option>)}
            </select>
          )}
          <select className="input !w-auto !py-3" value={volt} onChange={(e) => setVolt(e.target.value)} aria-label="Voltaj">
            <option value="all">Tüm voltajlar</option>
            {voltages.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          <select className="input !w-auto !py-3" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sırala">
            <option value="featured">Öne çıkanlar</option>
            <option value="price-asc">Fiyat: artan</option>
            <option value="price-desc">Fiyat: azalan</option>
            <option value="model">Model adı</option>
          </select>
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between text-sm text-muted">
        <span className="flex items-center gap-2"><SlidersHorizontal size={14} /><span>{list.length} ürün</span></span>
        {dq && <button type="button" className="underline" onClick={() => setQ("")}>Aramayı temizle</button>}
      </div>

      {list.length === 0 ? (
        <div className="card mt-6 p-12 text-center">
          <p className="font-semibold">Sonuç bulunamadı</p>
          <p className="mt-1 text-sm text-muted">Eşdeğer kodla deneyin: LR44 → AG13, A23 → 23A, DL2032 → CR2032.</p>
        </div>
      ) : (
        <Reveal key={`${cat}-${volt}-${sort}-${dq}`} stagger={0.05} className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {list.map((p, i) => <ProductCard key={p.sku} product={p} priority={i < 4} />)}
        </Reveal>
      )}
    </div>
  );
}
