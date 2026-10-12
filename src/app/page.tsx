import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Hero } from "@/components/Hero";
import { CategoryTiles } from "@/components/CategoryTiles";
import { FeatureGrid } from "@/components/FeatureGrid";
import { ProductCard } from "@/components/ProductCard";
import { Reveal } from "@/components/Reveal";
import { SectionHeading } from "@/components/SectionHeading";
import { getCatalog } from "@/lib/catalog";

export default async function HomePage() {
  const products = await getCatalog();
  const featured = products.filter((p) => p.featured).slice(0, 8);

  return (
    <>
      <Hero />

      <section className="container-x py-20">
        <SectionHeading eyebrow="Kategoriler" title="Cihazınıza göre seçin" text="Üç aile, on sekiz model. Pil kodunu biliyorsanız arama kutusuna yazın; bilmiyorsanız cihaz tipine göre ilerleyin." />
        <CategoryTiles />
      </section>

      <section className="container-x py-6">
        <SectionHeading eyebrow="Öne çıkanlar" title="En çok satan piller" href="/urunler" cta="Tüm ürünler" />
        <Reveal stagger={0.07} className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {featured.map((p, i) => (
            <ProductCard key={p.sku} product={p} priority={i < 2} />
          ))}
        </Reveal>
      </section>

      <section className="container-x py-20">
        <SectionHeading eyebrow="Neden Maxycell" title="Küçük pil, büyük standart" />
        <FeatureGrid />
      </section>

      <section className="container-x pb-10">
        <Reveal className="relative overflow-hidden rounded-[2rem] bg-night p-8 text-white sm:p-14">
          <div className="absolute inset-0 grid-bg-dark" />
          <div className="absolute -right-24 -top-24 h-80 w-80 glow-blue" />
          <div className="relative grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-center">
            <div>
              <p className="label-mono !text-blue-glow">Toptan &amp; Bayilik</p>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-5xl">Mağazanız için özel fiyat listesi</h2>
              <p className="mt-4 max-w-xl text-white/65">Saatçiler, elektronik mağazaları ve anahtarcılar için koli bazlı fiyatlandırma, stand ve POS materyali desteği.</p>
            </div>
            <div className="flex flex-wrap gap-3 lg:justify-end">
              <Link href="/iletisim" className="btn btn-primary !py-4 !px-7">Teklif İste <ArrowRight size={18} /></Link>
              <Link href="/hakkimizda" className="btn btn-light !py-4 !px-7">Markayı Tanı</Link>
            </div>
          </div>
        </Reveal>
      </section>
    </>
  );
}
