import "server-only";

/**
 * Bank-transfer details for the order confirmation page. Nothing is invented: the page only shows the block when
 * COMPANY_IBAN is set (COMPANY_IBAN_HOLDER and COMPANY_BANK_NAME are optional but should match the tax documents).
 */
const read = (key: string) => process.env[key]?.trim() || undefined;

export function bankDetails(): { iban: string; holder?: string; bank?: string } | undefined {
  const iban = read("COMPANY_IBAN")?.replace(/\s+/g, "").toUpperCase();
  if (!iban || !/^TR\d{24}$/.test(iban)) return undefined;
  return { iban: iban.replace(/(.{4})/g, "$1 ").trim(), holder: read("COMPANY_IBAN_HOLDER"), bank: read("COMPANY_BANK_NAME") };
}
