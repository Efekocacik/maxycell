import type { ReactNode } from "react";
import Link from "next/link";
import { SellerIdentity } from "./SellerIdentity";
import { CONSENT_VERSION, CONTRACT_PATH, CONTRACT_TITLE, LEGAL_LAST_UPDATED, PRIVACY_PATH, RETURNS_PATH } from "@/lib/legalCopy";

export const legalLinks = [
  { href: CONTRACT_PATH, label: CONTRACT_TITLE },
  { href: PRIVACY_PATH, label: "Gizlilik ve KVKK" },
  { href: RETURNS_PATH, label: "İade ve İptal" },
  { href: "/teslimat", label: "Teslimat" },
];

/**
 * Shared shell for the contract pages: readable column, seller block, cross-links.
 * The date under the title is the one LEGAL_LAST_UPDATED constant; `showVersion` adds the text version that is
 * stored with every consent (contract and KVKK pages).
 */
export function LegalPage({ title, children, showVersion = false }: { title: string; children: ReactNode; showVersion?: boolean }) {
  return (
    <div className="container-x py-14 sm:py-20">
      <div className="mx-auto max-w-3xl">
        <p className="label-mono">Yasal</p>
        <h1 className="mt-3 text-4xl font-medium tracking-tight sm:text-5xl">{title}</h1>
        <p className="mt-3 text-sm text-muted">
          Son güncelleme: {LEGAL_LAST_UPDATED}
          {showVersion && <> · Metin sürümü: <span className="font-mono">{CONSENT_VERSION}</span></>}
        </p>

        <SellerIdentity className="mt-6" />

        <div className="legal mt-10 space-y-8 text-[0.95rem] leading-relaxed text-ink-2 [&_a]:underline [&_a]:underline-offset-2 [&_h2]:mb-3 [&_h2]:text-3xl [&_h2]:text-ink [&_h3]:mb-2 [&_h3]:mt-5 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-ink [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_ul]:space-y-1.5">{children}</div>

        <nav aria-label="Diğer yasal sayfalar" className="mt-14 flex flex-wrap gap-2 border-t border-line pt-6">
          {legalLinks.map((l) => (
            <Link key={l.href} href={l.href} className="chip hover:border-ink hover:text-ink">{l.label}</Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
