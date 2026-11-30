import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { products } from "@/data/products";
import { getCategory } from "@/data/categories";
import { getCatalog, getCatalogModel } from "@/lib/catalog";
import { ProductGallery } from "@/components/ProductGallery";
import { ProductPurchase } from "@/components/ProductPurchase";
import { ProductCard } from "@/components/ProductCard";
import { CategoryChip } from "@/components/CategoryChip";
import { Reveal } from "@/components/Reveal";
import { SectionHeading } from "@/components/SectionHeading";
import { StickyBuyBar } from "@/components/StickyBuyBar";
import { PackSku } from "@/components/PackSelector";
import { cardRange, modelListed, withSuffix } from "@/lib/packs";
import type { Product } from "@/lib/types";
import { familyTint } from "@/lib/family";
import { SITE_URL } from "@/lib/site";
import { jsonLd as jsonLdString } from "@/lib/jsonld";

// Stock and prices come from the store: rebuild the page at most every minute (also when the build had no store connection).
export const revalidate = 60; // = STORE_REVALIDATE_SECONDS (must be a literal)

export const generateStaticParams = () => products.map((p) => ({ slug: p.slug }));

/**
 * Card counts the store sells for a model (its "Yakında" packs left out): titles, chips and the spec row name only
 * these, so no search snippet promises a pack that cannot be bought. Empty for a model sold in no pack yet.
 */
const sellableCards = (options: Product[]) => options.filter((o) => !o.comingSoon).map((o) => o.cards ?? 1);

/** "1–3", "1 veya 3", "3" (only a bigger pack on sale); undefined when the single card alone (or nothing) is sold. */
const sellableRange = (options: Product[]) => {
  const cards = sellableCards(options);
  return cards.length > 1 || (cards.length === 1 && cards[0] > 1) ? cardRange(cards) : undefined;
};

/** "6'lı", "6'lı set", "karışık set": what one option of a single-option product holds (never an unconfirmed count). */
const packNoun = (p: Product) => (p.countUnknown ? "karışık set" : `${withSuffix(p.packSize)}${p.set ? " set" : ""}`);

/** The product kind under the heading: "3V Lityum Düğme Pil", "12V / 3V Karışık Pil Seti". */
const kindOf = (p: Product) =>
  `${p.voltage} ${p.chemistry} ${p.category === "ozel-alkalin" || p.chemistry === "Karışık" ? "Pil" : "Düğme Pil"}${p.set ? " Seti" : ""}`;

/** "2 × CR2032 · 2 × CR2025 · 2 × CR2016", or the bare models while the counts are unknown. */
const contentsLine = (p: Product) => (p.contents ?? []).map((c) => (c.count ? `${c.count} × ${c.model}` : c.model)).join(" · ");
export async function generateMetadata({ params }: PageProps<"/urunler/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const model = await getCatalogModel(slug);
  if (!model) return {};
  const p = model.face;
  // One page sells every pack of a model: its title names the card and the range the store sells, not the single card's
  // size. With one sellable option (or none: a "Yakında" model) it reads like a single card.
  const range = sellableRange(model.options);
  const perCard = p.piecesPerCard ?? p.packSize;
  return {
    title: p.set
      ? `${p.model} ${kindOf(p)}${p.countUnknown ? "" : ` · ${withSuffix(p.packSize)}`}`
      : range
        ? `${p.model} ${p.voltage} ${p.chemistry} Pil · ${withSuffix(perCard)} kart, ${range} kart paket`
        : `${p.model} ${p.voltage} ${p.chemistry} Pil · ${withSuffix(p.packSize)}`,
    description: range ? `${p.description} ${range} kartlık paket seçenekleriyle.` : p.description,
    // A drawn stand-in is not shared as the product photo: such a page keeps the site's own preview image.
    ...(p.representativeImage ? {} : { openGraph: { images: [{ url: `/products/${p.slug}/front-lg.webp` }] } }),
    // A model the store does not sell yet (in any pack) stays reachable (old links, "Yakında" page) but is kept out of search.
    ...(!modelListed(p) ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function ProductPage({ params }: PageProps<"/urunler/[slug]">) {
  const { slug } = await params;
  const model = await getCatalogModel(slug);
  if (!model) notFound();
  // `product` is the model (its single card, the face of every listing); `options` are its packs, 1–5 cards for every
  // model, just the product itself for a mixed set. The buy box sells the one `?kart=N` selects.
  const { face: product, options } = model;
  const packs = options.length > 1;
  const range = packs ? sellableRange(options) : undefined;
  const category = getCategory(product.category)!;
  const related = (await getCatalog()).filter((p) => p.category === product.category && p.slug !== product.slug).slice(0, 4);
  const url = `${SITE_URL}/urunler/${product.slug}`;
  const offer = (p: typeof product) => ({
    "@type": "Offer",
    url: packs ? `${url}?kart=${p.cards ?? 1}` : url,
    ...(packs ? { name: `${p.cards} kart (${p.packSize} adet)`, sku: p.sku } : {}),
    priceCurrency: "TRY",
    price: p.price.toFixed(2),
    availability: p.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
  });
  // Only packs the store sells get an offer: a "Yakında" pack's price is a placeholder.
  const onSale = options.filter((p) => !p.comingSoon);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.sku,
    brand: { "@type": "Brand", name: "Maxycell" },
    // A drawn stand-in must not reach shopping or social surfaces as the product photo: no image until real photos arrive.
    ...(product.representativeImage ? {} : { image: `${SITE_URL}/products/${product.slug}/front-lg.webp` }),
    url,
    description: product.description,
    // No offer for a model that is not sold yet: its price is only a placeholder. Several packs on sale: one offer each.
    ...(onSale.length === 0
      ? {}
      : packs
        ? {
            offers: {
              "@type": "AggregateOffer",
              url,
              priceCurrency: "TRY",
              lowPrice: Math.min(...onSale.map((p) => p.price)).toFixed(2),
              highPrice: Math.max(...onSale.map((p) => p.price)).toFixed(2),
              offerCount: onSale.length,
              availability: onSale.some((p) => p.inStock) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
              offers: onSale.map(offer),
            },
          }
        : { offers: offer(product) }),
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

  // A set has no single capacity, size or temperature range: each model it holds gets its own row instead.
  const parts = product.contents ?? [];
  const specs: [string, string][] = parts.length
    ? [
        ["Model", product.model],
        ["Kimya", product.chemistry === "Karışık" ? parts.map((c) => `${c.chemistry} (${c.model})`).join(" + ") : product.chemistry],
        ["Voltaj", product.voltage],
        ...parts.map((c): [string, string] => [
          c.model,
          `${product.chemistry === "Karışık" ? `${c.voltage} ${c.chemistry.toLocaleLowerCase("tr")} · ` : ""}${c.capacityMah} mAh · ${c.diameterMm} × ${c.heightMm} mm`,
        ]),
        ...(product.countUnknown ? [] : [["Paket", `${product.packSize} adet (${parts.map((c) => (c.count ? `${c.count} × ${c.model}` : c.model)).join(", ")})`] as [string, string]]),
      ]
    : [
        ["Model", product.model],
        ["Kimya", product.chemistry],
        ["Voltaj", product.voltage],
        ["Kapasite", `${product.spec.capacityMah} mAh (tipik)`],
        ["Çap × Yükseklik", `${product.spec.diameterMm} × ${product.spec.heightMm} mm`],
        ["Çalışma sıcaklığı", product.spec.tempRange],
        ["Paket", packs ? `${product.piecesPerCard} adet / kart${range ? ` · ${range} kart` : ""}` : `${product.packSize} adet blister`],
      ];
  if (!parts.length && product.spec.weightG) specs.splice(4, 0, ["Ağırlık", `${product.spec.weightG} g / adet`]);

  return (
    <>
      <div className="container-x pb-24 pt-6 sm:pt-10">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(breadcrumbLd) }} />
        <nav className="mb-6 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted" aria-label="breadcrumb">
          <Link href="/" className="hover:text-ink">Ana sayfa</Link><ChevronRight size={14} />
          <Link href={`/kategori/${category.slug}`} className="hover:text-ink">{category.shortName}</Link><ChevronRight size={14} />
          <span className="font-medium text-ink">{product.model}</span>
        </nav>

        <div className="grid gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
          {/* The gallery stays pinned while the right column scrolls past it. */}
          <div className="lg:sticky lg:top-24 lg:self-start">
            <ProductGallery front={product.images.front} back={product.images.back} alt={product.name} tint={familyTint[product.category].cls} />
            {product.representativeImage && (
              <p className="mt-3 text-center text-xs text-muted" data-testid="representative-image-note">
                Görsel temsilidir; ürün fotoğrafı yakında eklenecek.
              </p>
            )}
          </div>

          <div>
            <div className="flex flex-wrap gap-2">
              <CategoryChip slug={product.category} chemistry={product.chemistry} />
              <span className="chip">{product.voltage}</span>
              <span className="chip">
                {packs ? `${withSuffix(product.piecesPerCard ?? product.packSize)} kart${range ? ` · ${range} kart` : ""}` : product.set ? packNoun(product) : `${withSuffix(product.packSize)} paket`}
              </span>
            </div>
            <h1 className={`display mt-5 ${product.set ? "text-[clamp(2rem,4.5vw,3.5rem)]" : "text-[clamp(3rem,7vw,5.5rem)]"}`}>{product.model}</h1>
            <p className="mt-3 text-xl text-ink-2">{kindOf(product)}</p>
            {parts.length > 0 ? (
              <p className="mt-3 text-sm text-muted" data-testid="set-contents"><span className="font-semibold text-ink">İçerik:</span> {contentsLine(product)}</p>
            ) : product.equivalents.length > 0 && (
              <p className="mt-3 text-sm text-muted"><span className="font-semibold text-ink">Eşdeğer kodlar:</span> {product.equivalents.join(" · ")}</p>
            )}
            <p className="mt-5 leading-relaxed text-ink-2">{product.description}</p>

            <div className="mt-8"><ProductPurchase options={options} /></div>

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
                <div className="flex justify-between gap-4 border-b border-line py-3.5 text-sm">
                  <dt className="text-muted">Stok kodu</dt>
                  <dd className="text-right font-mono font-semibold">{packs ? <PackSku options={options} /> : product.sku}</dd>
                </div>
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
      <StickyBuyBar options={options} />
    </>
  );
}
