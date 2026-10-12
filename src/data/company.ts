/**
 * Legal and contact details shown on the contract pages, the footer and the contact page.
 * Set them in Vercel (Settings → Environment Variables) so no code change is needed:
 *   COMPANY_LEGAL_NAME, COMPANY_TAX_OFFICE, COMPANY_TAX_NO, COMPANY_MERSIS, COMPANY_ADDRESS,
 *   COMPANY_EMAIL, COMPANY_PHONE, COMPANY_WHATSAPP, COMPANY_KEP
 * Values in [brackets] are placeholders that must be replaced before going live; iyzico's
 * merchant review checks that these pages carry real company information.
 */
const env = (key: string, fallback: string) => (process.env[key]?.trim() ? process.env[key]!.trim() : fallback);

export const company = {
  brand: "Maxycell",
  site: process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.maxycell.com.tr",
  legalName: env("COMPANY_LEGAL_NAME", "[Ticari unvan]"),
  taxOffice: env("COMPANY_TAX_OFFICE", "[Vergi dairesi]"),
  taxNo: env("COMPANY_TAX_NO", "[Vergi no]"),
  mersis: env("COMPANY_MERSIS", "[MERSİS no]"),
  address: env("COMPANY_ADDRESS", "[Açık adres]"),
  email: env("COMPANY_EMAIL", "info@maxycell.com.tr"),
  phone: env("COMPANY_PHONE", "[Telefon]"),
  whatsapp: env("COMPANY_WHATSAPP", ""),
  kep: env("COMPANY_KEP", ""),
};

export const companyIsPlaceholder = Object.values({
  legalName: company.legalName,
  taxNo: company.taxNo,
  address: company.address,
  phone: company.phone,
}).some((v) => v.startsWith("["));
