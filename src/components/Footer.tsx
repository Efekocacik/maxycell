import Link from "next/link";
import { Logo } from "./Logo";
import { categories } from "@/data/categories";
import { legalLinks } from "./LegalPage";
import { HalftoneSlot } from "./HalftoneSlot";
import { FooterPacks } from "./FooterPacks";
import { BackToTop } from "./BackToTop";
import { PaymentLogos } from "./PaymentLogos";
import { SellerIdentity } from "./SellerIdentity";
import { DISPATCH_NOTE } from "@/lib/shipping";

const col = "space-y-2.5 text-sm";
const link = "text-white/75 transition-colors hover:text-white";
const head = "label-mono mb-4 !text-white/60";

/** Closing panel: real links on deep trust blue, then the brand name printed in halftone dots with the packs resting on it. */
export function Footer() {
  return (
    <footer className="relative mt-24 overflow-hidden bg-navy text-white">
      <div className="container-x relative z-20 grid gap-12 pb-10 pt-16 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo light />
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-white/65">
            New York tasarımı, Türkiye&apos;de güvenilir tedarik. Lityum ve alkalin düğme piller, çocuk güvenlikli ambalajda.
          </p>
          <p className="mt-6 flex max-w-sm items-start gap-2 text-xs text-white/65"><span className="status-dot mt-1 shrink-0" /> {DISPATCH_NOTE}</p>
        </div>
        <nav aria-label="Kategoriler">
          <h4 className={head}>Kategoriler</h4>
          <ul className={col}>
            {categories.map((c) => (
              <li key={c.slug}><Link className={link} href={`/kategori/${c.slug}`}>{c.name}</Link></li>
            ))}
            <li><Link className={link} href="/urunler">Tüm ürünler</Link></li>
          </ul>
        </nav>
        <nav aria-label="Kurumsal">
          <h4 className={head}>Kurumsal</h4>
          <ul className={col}>
            <li><Link className={link} href="/hakkimizda">Hakkımızda</Link></li>
            <li><Link className={link} href="/bayilik">Bayilik ve toptan</Link></li>
            <li><Link className={link} href="/iletisim">İletişim</Link></li>
            <li><Link className={link} href="/sss">Sık Sorulan Sorular</Link></li>
          </ul>
        </nav>
        <nav aria-label="Yasal">
          <h4 className={head}>Yasal</h4>
          <ul className={col}>
            {legalLinks.map((l) => (
              <li key={l.href}><Link className={link} href={l.href}>{l.label}</Link></li>
            ))}
          </ul>
        </nav>
      </div>

      {/* Seller identity and the payment logos: on every page, above the halftone wordmark. */}
      <div className="container-x relative z-20 flex flex-col gap-6 border-t border-white/15 pb-10 pt-8 md:flex-row md:items-start md:justify-between">
        <SellerIdentity variant="footer" className="max-w-xl" />
        <PaymentLogos variant="footer" className="md:ml-auto" />
      </div>

      <HalftoneSlot>
        <FooterPacks />
      </HalftoneSlot>

      <div className="relative z-20 border-t border-white/15">
        <div className="container-x flex flex-col items-center justify-between gap-3 py-5 text-xs text-white/65 sm:flex-row">
          <span>© {new Date().getFullYear()} Maxycell. Tüm hakları saklıdır.</span>
          <span className="font-mono">Kapıda ödeme · Kart · Havale / EFT</span>
          <BackToTop />
        </div>
      </div>
    </footer>
  );
}
