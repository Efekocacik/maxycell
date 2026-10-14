import type { MetadataRoute } from "next";
import { products } from "@/data/products";
import { categories } from "@/data/categories";
import { SITE_URL } from "@/lib/site";

const base = SITE_URL;

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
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
