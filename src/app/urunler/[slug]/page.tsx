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
import { StickyBuyBar } from "@/components/StickyBuyBar";
import { familyTint } from "@/lib/family";
import { SITE_URL } from "@/lib/site";
import { jsonLd as jsonLdString } from "@/lib/jsonld";

// Stock and prices come from the store: rebuild the page at most every 5 minutes (also when the build had no store connection).
export const revalidate = 300;

export const generateStaticParams = () => products.map((p) => ({ slug: p.slug }));

export async function generateMetadata({ params }: PageProps<"/urunler/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = (await getCatalog()).find((x) => x.slug === slug);
  if (!p) return {};
  return {
    title: `${p.model} ${p.voltage} ${p.chemistry} Pil ${p.packSize}'li`,
    description: p.description,
    openGraph: { images: [{ url: `/products/${p.slug}/front-lg.webp` }] },
    // A model the store does not sell yet stays reachable (old links, "Yakında" page) but is kept out of search.
    ...(p.comingSoon ? { robots: { index: false, follow: true } } : {}),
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
    image: `${SITE_URL}/products/${product.slug}/front-lg.webp`,
    url: `${SITE_URL}/urunler/${product.slug}`,
    description: product.description,
    // No offer for a model that is not sold yet: its price is only a placeholder.
    ...(product.comingSoon
      ? {}
      : {
          offers: {
            "@type": "Offer",
            url: `${SITE_URL}/urunler/${product.slug}`,
            priceCurrency: "TRY",
            price: product.price.toFixed(2),
            availability: product.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
          },
        }),
  };

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Ana sayfa", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: category.shortName, item: `${SITE_URL}/kategori/${category.slug}` },
      { "@type": "ListItem", position: 3, name: product.model, item: `${SITE_URL}/urunler/${product.slug}` },
    ],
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
    <>
      <div className="container-x pb-24 pt-6 sm:pt-10">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(breadcrumbLd) }} />
        <nav className="mb-6 flex items-center gap-1.5 text-sm text-muted" aria-label="breadcrumb">
          <Link href="/" className="hover:text-ink">Ana sayfa</Link><ChevronRight size={14} />
          <Link href={`/kategori/${category.slug}`} className="hover:text-ink">{category.shortName}</Link><ChevronRight size={14} />
          <span className="font-medium text-ink">{product.model}</span>
        </nav>

        <div className="grid gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
          {/* The gallery stays pinned while the right column scrolls past it. */}
          <div className="lg:sticky lg:top-24 lg:self-start">
            <ProductGallery front={product.images.front} back={product.images.back} alt={product.name} tint={familyTint[product.category].cls} />
          </div>

          <div>
            <div className="flex flex-wrap gap-2">
              <CategoryChip slug={product.category} chemistry={product.chemistry} />
              <span className="chip">{product.voltage}</span>
              <span className="chip">{product.packSize}&apos;li paket</span>
            </div>
            <h1 className="display mt-5 text-[clamp(3rem,7vw,5.5rem)]">{product.model}</h1>
            <p className="mt-3 text-xl text-ink-2">{product.voltage} {product.chemistry} {product.category === "ozel-alkalin" ? "Pil" : "Düğme Pil"}</p>
            {product.equivalents.length > 0 && (
              <p className="mt-3 text-sm text-muted"><span className="font-semibold text-ink">Eşdeğer kodlar:</span> {product.equivalents.join(" · ")}</p>
            )}
            <p className="mt-5 leading-relaxed text-ink-2">{product.description}</p>

            <div className="mt-8"><ProductPurchase product={product} /></div>

            <ul className="mt-6 grid gap-2 sm:grid-cols-2">
              {product.highlights.map((h) => (
                <li key={h} className="flex items-start gap-2 text-sm"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue" />{h}</li>
              ))}
            </ul>

            <Reveal className="mt-14">
              <p className="label-mono">Teknik özellikler</p>
              <dl className="mt-4 border-t border-ink">
                {specs.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 border-b border-line py-3.5 text-sm">
                    <dt className="text-muted">{k}</dt>
                    <dd className="text-right font-mono font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
            </Reveal>

            <Reveal className="mt-14">
              <p className="label-mono">Kullanım alanları</p>
              <ul className="mt-4 flex flex-wrap gap-2">
                {product.uses.map((u) => <li key={u} className="rounded-full border border-line bg-surface px-4 py-2 text-sm">{u}</li>)}
              </ul>
              <p className="mt-6 text-xs leading-relaxed text-muted">
                Uyarı: Düğme pilleri çocuklardan uzak tutun; yutulması halinde derhal sağlık kuruluşuna başvurun. Kısa devre yaptırmayın, ateşe atmayın, şarj etmeyin.
              </p>
            </Reveal>
          </div>
        </div>

        {related.length > 0 && (
          <section className="mt-24">
            <SectionHeading eyebrow="Aynı aileden" title={`Diğer ${category.shortName} modelleri`} href={`/kategori/${category.slug}`} />
            <ul className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
              {related.map((p) => <li key={p.sku}><ProductCard product={p} /></li>)}
            </ul>
          </section>
        )}
      </div>
      <StickyBuyBar product={product} />
    </>
  );
}
