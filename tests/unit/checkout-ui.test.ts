import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CHECKOUT_DRAFT_KEY, clearDraft, loadDraft, saveDraft } from "@/lib/checkoutDraft";
import { parseUnavailable, reasonText } from "@/lib/checkoutNotices";

/** Minimal sessionStorage stand-in (the unit tests run in node). */
const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

describe("saved checkout form", () => {
  beforeEach(() => {
    (globalThis as { sessionStorage?: unknown }).sessionStorage = memory();
  });
  afterEach(() => {
    delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
  });

  it("keeps only the known plain fields and the payment choice, never the honeypot or anything card-like", () => {
    saveDraft({ form: { firstName: "Ayşe", email: "a@b.co", website: "spam", cardNumber: "5528790000000008", note: "" }, payment: "bacs" });
    const raw = sessionStorage.getItem(CHECKOUT_DRAFT_KEY)!;
    expect(raw).not.toContain("spam");
    expect(raw).not.toContain("5528");
    expect(loadDraft()).toEqual({ form: { firstName: "Ayşe", email: "a@b.co" }, payment: "bacs" });
  });

  it("leaves no record when nothing is typed, and clearDraft removes it", () => {
    saveDraft({ form: { firstName: "" }, payment: "cod" });
    expect(sessionStorage.getItem(CHECKOUT_DRAFT_KEY)).toBeNull();
    saveDraft({ form: { firstName: "Ali" }, payment: "cod" });
    clearDraft();
    expect(loadDraft()).toBeNull();
  });

  it("distrusts what is in storage: unknown keys, wrong types, over-long values and unknown payments are dropped", () => {
    sessionStorage.setItem(CHECKOUT_DRAFT_KEY, JSON.stringify({ form: { firstName: "x".repeat(500), lastName: 5, evil: "<script>" }, payment: "bitcoin" }));
    const d = loadDraft()!;
    expect(d.form.firstName).toHaveLength(60);
    expect(d.form).not.toHaveProperty("lastName");
    expect(d.form).not.toHaveProperty("evil");
    expect(d.payment).toBeUndefined();
    sessionStorage.setItem(CHECKOUT_DRAFT_KEY, "{not json");
    expect(loadDraft()).toBeNull();
  });

  it("works without any storage (private mode, server)", () => {
    delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
    expect(loadDraft()).toBeNull();
    expect(() => saveDraft({ form: { firstName: "Ali" } })).not.toThrow();
    expect(() => clearDraft()).not.toThrow();
  });
});

describe("409 unavailable lines", () => {
  it("keeps well-formed entries only", () => {
    expect(
      parseUnavailable([
        { sku: "A", name: "AG6 · 10'lu", reason: "out_of_stock" },
        { sku: "B", reason: "limited", available: 2.9 },
        { sku: "C", name: "x", reason: "nonsense" },
        { name: "no sku", reason: "not_sold" },
        null,
      ]),
    ).toEqual([
      { sku: "A", name: "AG6 · 10'lu", reason: "out_of_stock" },
      { sku: "B", name: "B", reason: "limited", available: 2 },
    ]);
    expect(parseUnavailable("x")).toEqual([]);
    expect(parseUnavailable(undefined)).toEqual([]);
  });

  it("says why each line cannot be bought", () => {
    expect(reasonText({ sku: "A", name: "A", reason: "out_of_stock" })).toBe("stokta yok");
    expect(reasonText({ sku: "A", name: "A", reason: "not_sold" })).toBe("şu an satışta değil");
    expect(reasonText({ sku: "A", name: "A", reason: "limited", available: 3 })).toBe("en fazla 3 adet sipariş verilebilir");
    expect(reasonText({ sku: "A", name: "A", reason: "limited", available: 0 })).toBe("istenen adet stokta yok");
  });
});
