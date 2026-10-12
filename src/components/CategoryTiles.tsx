import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { categories } from "@/data/categories";
import { Reveal } from "./Reveal";

const cover: Record<string, string> = {
  "lityum-dugme": "/products/cr2450/front-md.webp",
  "alkalin-dugme": "/products/ag10/front-md.webp",
  "ozel-alkalin": "/products/4lr44/front-md.webp",
};
const glow: Record<string, string> = { blue: "glow-blue", red: "glow-red", green: "glow-green" };
const ring: Record<string, string> = { blue: "hover:border-blue", red: "hover:border-red", green: "hover:border-green" };

export function CategoryTiles() {
  return (
    <Reveal stagger={0.12} className="grid gap-4 md:grid-cols-3">
      {categories.map((c) => (
        <Link key={c.slug} href={`/kategori/${c.slug}`} className={`card group relative overflow-hidden p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-lift ${ring[c.accent]}`}>
          <div className={`absolute -right-16 -top-16 h-56 w-56 ${glow[c.accent]} opacity-70 transition-opacity group-hover:opacity-100`} />
          <div className="relative flex items-start justify-between">
            <div>
              <span className={`chip ${c.accent === "blue" ? "chip-blue" : c.accent === "red" ? "chip-red" : "chip-green"}`}>{c.voltage}</span>
              <h3 className="mt-3 text-2xl font-bold tracking-tight">{c.name}</h3>
              <p className="mt-1 text-sm text-muted">{c.tagline}</p>
            </div>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-white transition-colors group-hover:bg-ink group-hover:text-white">
              <ArrowUpRight size={18} />
            </span>
          </div>
          <div className="relative mt-6 h-44">
            <Image src={cover[c.slug]} alt={c.name} fill sizes="(max-width: 768px) 100vw, 33vw" className="object-contain object-bottom drop-shadow-[0_20px_30px_rgba(11,19,36,0.2)] transition-transform duration-500 group-hover:scale-105 group-hover:-rotate-2" />
          </div>
        </Link>
      ))}
    </Reveal>
  );
}
