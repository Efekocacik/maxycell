import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { categories, getCategory } from "@/data/categories";
import { familyTint } from "@/lib/family";
import { ProductExplorer } from "@/components/ProductExplorer";
import { Reveal } from "@/components/Reveal";
import { getCatalog } from "@/lib/catalog";
import { countModels, countSets } from "@/lib/packs";
import { cn } from "@/lib/utils";

// Stock and prices come from the store: rebuild at most every minute (also when the build had no store connection).
export const revalidate = 60; // = STORE_REVALIDATE_SECONDS (must be a literal)

export const generateStaticParams = () => categories.map((c) => ({ slug: c.slug }));

export async function generateMetadata({ params }: PageProps<"/kategori/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const c = getCategory(slug);
  return c ? { title: c.name, description: c.description } : {};
}

export default async function CategoryPage({ params }: PageProps<"/kategori/[slug]">) {
  const { slug } = await params;
  const c = getCategory(slug);
  if (!c) notFound();
  const products = (await getCatalog()).filter((p) => p.category === c.slug);
  const sets = countSets(products);

  return (
    <div className="container-x pb-24 pt-6 sm:pt-8">
      <Reveal className={cn("rounded-[2rem] px-6 py-14 sm:px-12 sm:py-20", familyTint[c.slug].cls)}>
        <p className="label-mono !text-ink/60">{c.voltage} · {countModels(products)} model{sets > 0 && ` · ${sets} set`}</p>
        <h1 className="display mt-4 text-[clamp(2.6rem,7vw,6rem)]">{c.name}</h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-2">{c.description}</p>
      </Reveal>
      <div className="mt-10">
        <ProductExplorer products={products} initialCategory={c.slug} hideCategoryFilter />
      </div>
    </div>
  );
}
