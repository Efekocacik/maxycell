import Link from "next/link";
import { ArrowRight } from "lucide-react";

export function SectionHeading({ eyebrow, title, text, href, cta }: { eyebrow: string; title: string; text?: string; href?: string; cta?: string }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        <p className="label-mono">{eyebrow}</p>
        <h2 className="serif mt-2 text-3xl font-medium tracking-tight sm:text-5xl">{title}</h2>
        {text && <p className="mt-3 text-muted leading-relaxed">{text}</p>}
      </div>
      {href && (
        <Link href={href} className="btn btn-ghost shrink-0">
          {cta ?? "Tümünü gör"} <ArrowRight size={16} />
        </Link>
      )}
    </div>
  );
}
