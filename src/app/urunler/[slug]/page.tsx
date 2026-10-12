import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { products } from "@/data/products";
import { getCategory } from "@/data/categories";
import { getCatalog } from "@/lib/catalog";
import { ProductGallery } from "@/components/ProductGallery";
import { ProductPurchase } from "@/components/ProductPurchase";
import { ProductCard } from "@/components/ProductCard";
import { CategoryChip } from "@/components/CategoryChip";
import { Reveal } from "@/components/Reveal";
import { SectionHeading } from "@/components/SectionHeading";

export const generateStaticParams = () => products.map((p) => ({ slug: p.slug }));

export async function generateMetadata({ params }: PageProps<"/urunler/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = products.find((x) => x.slug === slug);
  if (!p) return {};
  return {
    title: `${p.model} ${p.voltage} ${p.chemistry} Pil ${p.packSize}'li`,
    description: p.description,
    openGraph: { images: [{ url: p.images.front }] },
  };
}

export default async function ProductPage({ params }: PageProps<"/urunler/[slug]">) {
  const { slug } = await params;
  const catalog = await getCatalog();
  const product = catalog.find((p) => p.slug === slug);
  if (!product) notFound();
  const category = getCategory(product.category)!;
  const related = catalog.filter((p) => p.category === product.category && p.slug !== product.slug).slice(0, 4);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.sku,
    brand: { "@type": "Brand", name: "Maxycell" },
    image: product.images.front,
    description: product.description,
    offers: {
      "@type": "Offer",
      priceCurrency: "TRY",
      price: product.price.toFixed(2),
      availability: product.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };

  const specs: [string, string][] = [
    ["Model", product.model],
    ["Kimya", product.chemistry],
    ["Voltaj", product.voltage],
    ["Kapasite", `${product.spec.capacityMah} mAh (tipik)`],
    ["Çap × Yükseklik", `${product.spec.diameterMm} × ${product.spec.heightMm} mm`],
    ["Çalışma sıcaklığı", product.spec.tempRange],
    ["Paket", `${product.packSize} adet blister`],
    ["Stok kodu", product.sku],
  ];
  if (product.spec.weightG) specs.splice(4, 0, ["Ağırlık", `${product.spec.weightG} g / adet`]);

  return (
    <div className="container-x py-8 sm:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <nav className="mb-6 flex items-center gap-1.5 text-sm text-muted" aria-label="breadcrumb">
        <Link href="/" className="hover:text-ink">Ana sayfa</Link><ChevronRight size={14} />
        <Link href={`/kategori/${category.slug}`} className="hover:text-ink">{category.shortName}</Link><ChevronRight size={14} />
        <span className="text-ink font-medium">{product.model}</span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
        <Reveal y={16}><ProductGallery front={product.images.front} back={product.images.back} alt={product.name} /></Reveal>

        <div>
          <div className="flex flex-wrap gap-2">
            <CategoryChip slug={product.category} chemistry={product.chemistry} />
            <span className="chip">{product.voltage}</span>
            <span className="chip">{product.packSize}&apos;li paket</span>
          </div>
          <h1 className="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">{product.model}</h1>
          <p className="mt-2 text-lg text-ink-2">{product.voltage} {product.chemistry} {product.category === "ozel-alkalin" ? "Pil" : "Düğme Pil"}</p>
          {product.equivalents.length > 0 && (
            <p className="mt-3 text-sm text-muted">
              <span className="font-semibold text-ink">Eşdeğer kodlar:</span> {product.equivalents.join(" · ")}
            </p>
          )}
          <p className="mt-5 leading-relaxed text-ink-2">{product.description}</p>

          <div className="mt-6"><ProductPurchase product={product} /></div>

          <ul className="mt-6 grid gap-2 sm:grid-cols-2">
            {product.highlights.map((h) => (
              <li key={h} className="flex items-start gap-2 text-sm"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue" />{h}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-16 grid gap-6 lg:grid-cols-2">
        <Reveal className="card p-6 sm:p-8">
          <p className="label-mono">Teknik özellikler</p>
          <dl className="mt-4 divide-y divide-line">
            {specs.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-3 text-sm">
                <dt className="text-muted">{k}</dt>
                <dd className="font-semibold text-right font-mono">{v}</dd>
              </div>
            ))}
          </dl>
        </Reveal>
        <Reveal className="card p-6 sm:p-8" delay={0.1}>
          <p className="label-mono">Kullanım alanları</p>
          <ul className="mt-4 grid gap-3">
            {product.uses.map((u) => (
              <li key={u} className="flex items-center gap-3 rounded-xl bg-surface-2 px-4 py-3 text-sm font-medium">{u}</li>
            ))}
          </ul>
          <p className="mt-6 text-xs leading-relaxed text-muted">
            Uyarı: Düğme pilleri çocuklardan uzak tutun; yutulması halinde derhal sağlık kuruluşuna başvurun. Kısa devre yaptırmayın, ateşe atmayın, şarj etmeyin.
          </p>
        </Reveal>
      </div>

      {related.length > 0 && (
        <section className="mt-20">
          <SectionHeading eyebrow="Aynı aileden" title={`Diğer ${category.shortName} modelleri`} href={`/kategori/${category.slug}`} />
          <Reveal stagger={0.07} className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {related.map((p) => <ProductCard key={p.sku} product={p} />)}
          </Reveal>
        </section>
      )}
    </div>
  );
}
