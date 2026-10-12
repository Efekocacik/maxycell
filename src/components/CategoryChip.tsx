import { getCategory } from "@/data/categories";

export function CategoryChip({ slug, chemistry }: { slug: string; chemistry?: string }) {
  const c = getCategory(slug);
  if (!c) return null;
  const tone = c.accent === "blue" ? "chip-blue" : c.accent === "red" ? "chip-red" : "chip-green";
  return <span className={`chip ${tone}`}>{chemistry ?? c.shortName}</span>;
}
