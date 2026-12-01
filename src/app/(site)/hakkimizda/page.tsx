import type { Metadata } from "next";
import Image from "next/image";
import { Reveal } from "@/components/Reveal";
import { company, companyIsPlaceholder } from "@/data/company";
import { categories } from "@/data/categories";
import { getCatalog } from "@/lib/catalog";
import { countListedModels, countListedSets } from "@/lib/packs";

export const metadata: Metadata = { title: "Hakkımızda", description: "Maxycell düğme pil koleksiyonu: lityum CR, alkalin AG ve özel boy piller; satıcı bilgileri." };

// The figures count what the store sells ("Yakında" models and sets left out): rebuilt with the catalogue every minute.
export const revalidate = 60; // = STORE_REVALIDATE_SECONDS (must be a literal)

export default async function AboutPage() {
  const products = await getCatalog();
  const count = (slug: string) => countListedModels(products.filter((p) => p.category === slug));
  const sets = countListedSets(products);
  return (
    <div className="container-x py-14">
      <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:items-center">
        <Reveal>
          <p className="label-mono">Hakkımızda</p>
          <h1 className="mt-2 text-4xl font-medium tracking-tight sm:text-5xl">New York tasarımı, Türkiye&apos;de güvenilir tedarik</h1>
          <p className="mt-6 leading-relaxed text-ink-2">
            Maxycell, saatçiden anahtarcıya, elektronikçiden eczaneye kadar her gün düğme pil satan işletmeler için tasarlandı.
            Ürün gamımızda {count("lityum-dugme")} lityum CR modeli, {count("alkalin-dugme")} alkalin AG modeli ve {count("ozel-alkalin")} özel boy alkalin pil{sets > 0 && `, ayrıca ${sets} karışık set`} bulunur.
          </p>
          <p className="mt-4 leading-relaxed text-ink-2">
            Her ürün sayfasında modelin voltajı, ölçüsü, kimyası ve eşdeğer kodları açıkça listelenir; kapıda ödeme ve 14 gün cayma hakkı (koşullar İade ve İptal sayfasında) ile sipariş verebilirsiniz.
          </p>
          {!companyIsPlaceholder && (
            <p className="mt-4 leading-relaxed text-ink-2">
              Bu sitede satılan ürünlerin satıcısı <b>{company.legalName}</b>&apos;dir; merkez adresi {company.address}.
            </p>
          )}
          <dl className="mt-8 grid grid-cols-2 gap-4 border-t border-line pt-6">
            {[[String(countListedModels(products)), "model"], [String(categories.length), "kimya ailesi"]].map(([k, v]) => (
              <div key={v}><dt className="text-3xl font-extrabold">{k}</dt><dd className="label-mono">{v}</dd></div>
            ))}
          </dl>
        </Reveal>
        <Reveal delay={0.15} className="card relative aspect-square overflow-hidden bg-surface-2">
          <div className="absolute inset-0 grid-bg" />
          <Image src="/products/cr2450/front-md.webp" alt="Maxycell CR2450" fill priority sizes="(max-width: 1024px) 100vw, 50vw" className="object-contain p-12 drop-shadow-[0_30px_40px_rgba(21,103,230,0.25)]" />
        </Reveal>
      </div>
    </div>
  );
}
