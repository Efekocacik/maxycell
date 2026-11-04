/**
 * Legal and contact details shown on the contract pages, the footer and the contact page.
 * Set them in Vercel (Settings → Environment Variables) or in the host's settings file so no code change is needed:
 *   COMPANY_LEGAL_NAME, COMPANY_TAX_OFFICE, COMPANY_TAX_NO, COMPANY_MERSIS, COMPANY_ADDRESS,
 *   COMPANY_EMAIL, COMPANY_PHONE, COMPANY_WHATSAPP, COMPANY_KEP
 * Values in [brackets] are placeholders that must be replaced before going live; iyzico's
 * merchant review checks that these pages carry real company information. The one e-mail address
 * (COMPANY_EMAIL) is used everywhere: contact page, legal pages, footer, structured data.
 *
 * Server-side data: the COMPANY_* variables do not exist in the browser, so client components must receive
 * these values as props (or use the constants of src/lib/legalCopy.ts).
 */
import { CONFIGURED_SITE_URL, SITE_URL } from "@/lib/site";

export { CONSENT_VERSION, LEGAL_LAST_UPDATED } from "@/lib/legalCopy";

type Env = Record<string, string | undefined>;

/** Variables a live site cannot do without (KEP and WhatsApp are optional). */
const REQUIRED_FOR_LIVE = ["COMPANY_LEGAL_NAME", "COMPANY_TAX_OFFICE", "COMPANY_TAX_NO", "COMPANY_MERSIS", "COMPANY_ADDRESS", "COMPANY_EMAIL", "COMPANY_PHONE"] as const;

/** A build for the real domain: NEXT_PUBLIC_SITE_URL is an https address that is not the developer's own machine. */
export function isLiveBuild(e: Env, siteUrl: string | undefined): boolean {
  if (e.NEXT_PHASE !== "phase-production-build" || !siteUrl) return false;
  try {
    const u = new URL(siteUrl);
    return u.protocol === "https:" && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname) && !/\.(localhost|test)$/.test(u.hostname);
  } catch {
    return false;
  }
}

/** Names of the required company variables that are empty. */
export const missingCompanyVars = (e: Env) => REQUIRED_FOR_LIVE.filter((k) => !e[k]?.trim());

// A live build without the company data would publish "[Ticari unvan]" and a made-up e-mail on every legal page
// (and in the structured data), so it stops here instead of falling back silently. Development, tests and
// localhost builds keep the bracketed placeholders; running the server does not re-check (the host supplies
// the variables at start-up).
if (isLiveBuild(process.env, CONFIGURED_SITE_URL)) {
  const missing = missingCompanyVars(process.env);
  if (missing.length) {
    throw new Error(`Canlı derleme durduruldu: şirket bilgileri eksik (${missing.join(", ")}). Bunları .env.production.local veya deploy ayarlarına ekleyip yeniden derleyin.`);
  }
}

const env = (key: string, fallback: string) => (process.env[key]?.trim() ? process.env[key]!.trim() : fallback);

export const company = {
  brand: "Maxycell",
  site: SITE_URL,
  legalName: env("COMPANY_LEGAL_NAME", "[Ticari unvan]"),
  taxOffice: env("COMPANY_TAX_OFFICE", "[Vergi dairesi]"),
  taxNo: env("COMPANY_TAX_NO", "[Vergi no]"),
  mersis: env("COMPANY_MERSIS", "[MERSİS no]"),
  address: env("COMPANY_ADDRESS", "[Açık adres]"),
  email: env("COMPANY_EMAIL", "[E-posta]"),
  phone: env("COMPANY_PHONE", "[Telefon]"),
  whatsapp: env("COMPANY_WHATSAPP", ""),
  kep: env("COMPANY_KEP", ""),
};

/** True while any identity field is still a [bracketed] placeholder: the seller blocks stay hidden then. */
export const companyIsPlaceholder = Object.values({
  legalName: company.legalName,
  taxOffice: company.taxOffice,
  taxNo: company.taxNo,
  mersis: company.mersis,
  address: company.address,
  email: company.email,
  phone: company.phone,
}).some((v) => v.startsWith("["));

/** A value that is safe to publish (structured data, mailto links): set, and not a placeholder. */
export const isRealValue = (v: string) => Boolean(v) && !v.startsWith("[");

/** The seller block as label/value rows. KEP appears only when the company has one; nothing is invented. */
export const sellerRows: { label: string; value: string }[] = [
  { label: "Ticari unvan", value: company.legalName },
  { label: "Adres", value: company.address },
  { label: "Vergi dairesi / no", value: `${company.taxOffice} / ${company.taxNo}` },
  { label: "MERSİS no", value: company.mersis },
  { label: "Telefon", value: company.phone },
  { label: "E-posta", value: company.email },
  ...(company.kep ? [{ label: "KEP adresi", value: company.kep }] : []),
];

/** "Satıcı: unvan, VKN" for one-line mentions (checkout). Null while the data is still placeholder. */
export const sellerLine = companyIsPlaceholder ? null : `${company.legalName}, VKN ${company.taxNo}`;
