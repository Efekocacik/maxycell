import type { MetadataRoute } from "next";
import { categories } from "@/data/categories";
import { getCatalog } from "@/lib/catalog";
import { SITE_URL } from "@/lib/site";
import { modelListed } from "@/lib/packs";

const base = SITE_URL;

// Follows the store: a model drops out of (or joins) the list within a minute, also when the build had no store connection.
export const revalidate = 60; // = STORE_REVALIDATE_SECONDS (must be a literal)

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const lastModified = new Date();
  // One URL per model: packs are options of the model page (?kart=N), never pages of their own. Models the store sells in
  // no pack yet have a page (so old links work) but no place in the sitemap.
  const products = (await getCatalog()).filter(modelListed);
  const pages: MetadataRoute.Sitemap = [
    { url: base, priority: 1 },
    { url: `${base}/urunler`, priority: 0.9 },
    ...categories.map((c) => ({ url: `${base}/kategori/${c.slug}`, priority: 0.8 })),
    ...products.map((p) => ({ url: `${base}/urunler/${p.slug}`, priority: 0.7 })),
    { url: `${base}/bayilik`, priority: 0.6 },
    { url: `${base}/hakkimizda`, priority: 0.4 },
    { url: `${base}/iletisim`, priority: 0.4 },
    { url: `${base}/sss`, priority: 0.5 },
    ...["mesafeli-satis-sozlesmesi", "gizlilik-ve-kvkk", "iade-ve-iptal", "teslimat"].map((p) => ({ url: `${base}/${p}`, priority: 0.3 })),
  ];
  return pages.map((p) => ({ ...p, lastModified }));
}
