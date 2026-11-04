import type { PaymentMethod } from "./types";

/**
 * Non-sensitive checkout fields kept in sessionStorage while the customer is away on the card payment page, so a
 * declined or abandoned payment brings them back to a filled form. Card data never goes through here, and the
 * contract consent is deliberately not kept: it is given again for every attempt.
 * Pure TypeScript (no React), safe to import from client components of any page.
 */
export const CHECKOUT_DRAFT_KEY = "maxycell-checkout";

/** Longest value each field may hold; mirrors the server's caps in validateCheckout. */
export const DRAFT_FIELDS = { firstName: 60, lastName: 60, email: 300, phone: 30, line1: 300, district: 80, city: 80, postcode: 10, note: 500 } as const;
export type DraftField = keyof typeof DRAFT_FIELDS;
export type DraftForm = Record<DraftField, string>;

export interface CheckoutDraft {
  form: Partial<DraftForm>;
  payment?: PaymentMethod;
}

const PAYMENTS: PaymentMethod[] = ["cod", "cod_card", "bacs", "card"];

/** Storage can be missing, full or blocked (private modes): every access is guarded and failures are silent. */
const store = () => {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
};

/** Stores only the known fields of `form` (the honeypot and anything else in a wider form object stay out). */
export function saveDraft(draft: { form: Partial<Record<string, string>>; payment?: PaymentMethod }) {
  const s = store();
  if (!s) return;
  const form: Partial<DraftForm> = {};
  for (const k of Object.keys(DRAFT_FIELDS) as DraftField[]) if (draft.form[k]) form[k] = draft.form[k];
  try {
    // Nothing typed yet: do not leave an empty record behind.
    if (!Object.keys(form).length) s.removeItem(CHECKOUT_DRAFT_KEY);
    else s.setItem(CHECKOUT_DRAFT_KEY, JSON.stringify({ form, payment: draft.payment } satisfies CheckoutDraft));
  } catch {
    /* ignore */
  }
}

export function clearDraft() {
  try {
    store()?.removeItem(CHECKOUT_DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

/** Reads the saved draft back, keeping only known fields as capped strings (the storage is user-editable). */
export function loadDraft(): CheckoutDraft | null {
  const s = store();
  if (!s) return null;
  try {
    const raw = s.getItem(CHECKOUT_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { form?: Record<string, unknown>; payment?: unknown } | null;
    if (!parsed || typeof parsed !== "object") return null;
    const form: Partial<DraftForm> = {};
    for (const k of Object.keys(DRAFT_FIELDS) as DraftField[]) {
      const v = parsed.form?.[k];
      if (typeof v === "string" && v) form[k] = v.slice(0, DRAFT_FIELDS[k]);
    }
    const payment = PAYMENTS.find((p) => p === parsed.payment);
    return Object.keys(form).length || payment ? { form, payment } : null;
  } catch {
    return null;
  }
}
