import Link from "next/link";
import { Logo } from "./Logo";
import { categories } from "@/data/categories";
import { legalLinks } from "./LegalPage";

const col = "space-y-2.5 text-sm";
const link = "text-ink-2 transition-colors hover:text-white";

export function Footer() {
  return (
    <footer className="mt-24 border-t border-line">
      <div className="container-x grid gap-12 py-16 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo light />
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-muted">
            New York tasarımı, Türkiye&apos;de güvenilir tedarik. Lityum ve alkalin düğme pillerde uzun raf ömrü, cıvasız formül ve çocuk güvenlikli ambalaj.
          </p>
          <p className="mt-6 flex items-center gap-2 text-xs text-muted"><span className="status-dot" /> Siparişler aynı gün kargoda</p>
        </div>
        <nav aria-label="Kategoriler">
          <h4 className="label-mono mb-4">Kategoriler</h4>
          <ul className={col}>
            {categories.map((c) => (
              <li key={c.slug}><Link className={link} href={`/kategori/${c.slug}`}>{c.name}</Link></li>
            ))}
            <li><Link className={link} href="/urunler">Tüm ürünler</Link></li>
          </ul>
        </nav>
        <nav aria-label="Kurumsal">
          <h4 className="label-mono mb-4">Kurumsal</h4>
          <ul className={col}>
            <li><Link className={link} href="/hakkimizda">Hakkımızda</Link></li>
            <li><Link className={link} href="/iletisim">İletişim</Link></li>
            <li><Link className={link} href="/sss">Sık Sorulan Sorular</Link></li>
          </ul>
        </nav>
        <nav aria-label="Yasal">
          <h4 className="label-mono mb-4">Yasal</h4>
          <ul className={col}>
            {legalLinks.map((l) => (
              <li key={l.href}><Link className={link} href={l.href}>{l.label}</Link></li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="border-t border-line">
        <div className="container-x flex flex-col items-center justify-between gap-3 py-6 text-xs text-muted sm:flex-row">
          <span>© {new Date().getFullYear()} Maxycell. Tüm hakları saklıdır.</span>
          <span className="font-mono">Kapıda ödeme · 3D Secure · CE · RoHS</span>
        </div>
      </div>
    </footer>
  );
}
