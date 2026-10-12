import Link from "next/link";
import { Logo } from "./Logo";
import { categories } from "@/data/categories";

export function Footer() {
  return (
    <footer className="relative mt-24 bg-night text-white overflow-hidden">
      <div className="absolute inset-0 grid-bg-dark pointer-events-none" />
      <div className="absolute -top-40 left-1/2 -translate-x-1/2 h-80 w-[40rem] glow-blue pointer-events-none" />
      <div className="container-x relative py-16 grid gap-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo light />
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-white/60">
            New York tasarımı, Türkiye&apos;de güvenilir tedarik. Lityum ve alkalin düğme pillerde
            uzun raf ömrü, cıvasız formül ve çocuk güvenlikli ambalaj.
          </p>
          <div className="mt-6 flex items-center gap-2 text-xs text-white/60">
            <span className="status-dot" /> Siparişler aynı gün kargoda
          </div>
        </div>
        <div>
          <h4 className="label-mono !text-white/50 mb-4">Kategoriler</h4>
          <ul className="space-y-2.5 text-sm">
            {categories.map((c) => (
              <li key={c.slug}>
                <Link className="text-white/80 hover:text-white" href={`/kategori/${c.slug}`}>{c.name}</Link>
              </li>
            ))}
            <li><Link className="text-white/80 hover:text-white" href="/urunler">Tüm ürünler</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="label-mono !text-white/50 mb-4">Kurumsal</h4>
          <ul className="space-y-2.5 text-sm">
            <li><Link className="text-white/80 hover:text-white" href="/hakkimizda">Hakkımızda</Link></li>
            <li><Link className="text-white/80 hover:text-white" href="/iletisim">İletişim</Link></li>
            <li><Link className="text-white/80 hover:text-white" href="/sss">Sık Sorulan Sorular</Link></li>
            <li><Link className="text-white/80 hover:text-white" href="/sss#teslimat">Teslimat &amp; İade</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="label-mono !text-white/50 mb-4">Güvence</h4>
          <ul className="space-y-2.5 text-sm text-white/80">
            <li>Kapıda nakit / kart ile ödeme</li>
            <li>500 ₺ üzeri ücretsiz kargo</li>
            <li>14 gün koşulsuz iade</li>
            <li>CE · RoHS · %0 Cıva</li>
          </ul>
        </div>
      </div>
      <div className="relative border-t border-night-line">
        <div className="container-x py-6 flex flex-col sm:flex-row gap-3 items-center justify-between text-xs text-white/45">
          <span>© {new Date().getFullYear()} Maxycell. Tüm hakları saklıdır.</span>
          <span className="font-mono">maxycell.com.tr · designed in New York</span>
        </div>
      </div>
    </footer>
  );
}
