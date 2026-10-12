import type { ReactNode } from "react";
import Link from "next/link";
import { company } from "@/data/company";

export const legalLinks = [
  { href: "/mesafeli-satis-sozlesmesi", label: "Mesafeli Satış Sözleşmesi" },
  { href: "/gizlilik-ve-kvkk", label: "Gizlilik ve KVKK" },
  { href: "/iade-ve-iptal", label: "İade ve İptal" },
  { href: "/teslimat", label: "Teslimat" },
];

/** Shared shell for the contract pages: readable column, seller block, cross-links. */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <div className="container-x py-14 sm:py-20">
      <div className="mx-auto max-w-3xl">
        <p className="label-mono">Yasal</p>
        <h1 className="mt-3 text-4xl font-medium tracking-tight sm:text-5xl">{title}</h1>
        <p className="mt-3 text-sm text-muted">Son güncelleme: {updated}</p>

        <div className="mt-6 rounded-2xl border border-line bg-surface p-5 text-sm leading-relaxed text-ink-2">
          <p className="font-semibold text-ink">Satıcı</p>
          <p className="mt-1">{company.legalName} · {company.brand}</p>
          <p>{company.address}</p>
          <p>Vergi dairesi / no: {company.taxOffice} / {company.taxNo} · MERSİS: {company.mersis}</p>
          <p>E-posta: {company.email} · Telefon: {company.phone}</p>
        </div>

        <div className="legal mt-10 space-y-8 text-[0.95rem] leading-relaxed text-ink-2 [&_h2]:mb-3 [&_h2]:font-serif [&_h2]:text-3xl [&_h2]:text-ink [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_ul]:space-y-1.5">{children}</div>

        <nav aria-label="Diğer yasal sayfalar" className="mt-14 flex flex-wrap gap-2 border-t border-line pt-6">
          {legalLinks.map((l) => (
            <Link key={l.href} href={l.href} className="chip hover:text-white">{l.label}</Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
