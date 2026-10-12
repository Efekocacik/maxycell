import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { categories, getCategory } from "@/data/categories";
import { ProductExplorer } from "@/components/ProductExplorer";
import { getCatalog } from "@/lib/catalog";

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

  return (
    <div className="container-x py-10 sm:py-14">
      <div className="border-b border-line pb-10">
        <p className="label-mono">{c.voltage} · {products.length} model</p>
        <h1 className="mt-3 text-4xl tracking-tight sm:text-6xl">{c.name}</h1>
        <p className="mt-4 max-w-2xl text-muted leading-relaxed">{c.description}</p>
      </div>
      <div className="mt-8">
        <ProductExplorer products={products} initialCategory={c.slug} hideCategoryFilter />
      </div>
    </div>
  );
}
