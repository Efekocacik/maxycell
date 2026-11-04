import { company, companyIsPlaceholder } from "@/data/company";

/**
 * Seller identity (satıcı), one block for the footer, /iletisim and the legal pages. Every value comes from
 * src/data/company.ts; KEP is printed only when the company has one. While any value is still a [placeholder]
 * the whole block is hidden, so a bracketed unvan never reaches a customer.
 *  - footer: compact, light text on the navy footer
 *  - card: boxed, for the legal pages and the contact page
 */
export function SellerIdentity({ variant = "card", title = "Satıcı", className = "" }: { variant?: "footer" | "card"; title?: string; className?: string }) {
  if (companyIsPlaceholder) return null;
  const phone = company.phone.replace(/[^\d+]/g, "");
  const dark = variant === "footer";
  const tone = dark ? "text-white/65" : "text-ink-2";
  const strong = dark ? "text-white" : "text-ink";
  const link = dark ? "underline-offset-2 hover:text-white hover:underline" : "underline-offset-2 hover:text-ink hover:underline";
  return (
    <address
      data-testid="seller-identity"
      className={`not-italic ${dark ? "text-xs leading-relaxed" : "rounded-2xl border border-line bg-surface p-5 text-sm leading-relaxed"} ${tone} ${className}`}
    >
      <p className={`font-semibold ${strong}`}>{title}</p>
      <p className="mt-1">{company.legalName} · {company.brand}</p>
      <p>{company.address}</p>
      <p>Vergi dairesi / no: {company.taxOffice} / {company.taxNo} · MERSİS: {company.mersis}</p>
      <p>
        E-posta: <a className={link} href={`mailto:${company.email}`}>{company.email}</a>
        {" · "}Telefon: {phone.length > 5 ? <a className={link} href={`tel:${phone}`}>{company.phone}</a> : company.phone}
      </p>
      {company.kep && <p>KEP adresi: {company.kep}</p>}
    </address>
  );
}
