import { CONSENT_VERSION } from "./legalCopy";

/**
 * The consent given at checkout (Ön Bilgilendirme Formu + Mesafeli Satış Sözleşmesi + KVKK notice), stored on every order:
 * when, which text version (src/lib/legalCopy.ts is the single source) and from which address. A dispute can then show
 * exactly which wording the buyer accepted. Pure module: safe to import anywhere.
 */
export interface ConsentRecord {
  at: string;
  version: string;
  ip?: string;
}

/** Consent as of now. `ip` is only kept when it looks like a real address (it ends up in the order). */
export const consentRecord = (ip?: string): ConsentRecord => ({
  at: new Date().toISOString(),
  version: CONSENT_VERSION,
  ...(ip && /^[0-9a-f:.]{2,45}$/i.test(ip) ? { ip } : {}),
});
