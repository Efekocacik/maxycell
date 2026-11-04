import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyAvailabilityTo, findUnavailable, lineNote, unavailableMessage, type StockView } from "@/lib/availability";

const stock = (sku: string, model: string, over: Partial<StockView> = {}): StockView => ({ sku, model, packSize: 6, inStock: true, ...over });
const catalog: StockView[] = [
  stock("A", "CR2032"),
  stock("B", "CR2450", { inStock: false }),
  stock("C", "CR1616", { maxQuantity: 5 }),
  stock("D", "AG13", { inStock: false, comingSoon: true, packSize: 12 }),
];

describe("findUnavailable", () => {
  it("accepts lines that can be bought as asked", () => {
    expect(findUnavailable([{ sku: "A", quantity: 3 }, { sku: "C", quantity: 5 }], catalog)).toEqual([]);
  });
  it("names every line that cannot, with its reason", () => {
    const u = findUnavailable(
      [{ sku: "A", quantity: 1 }, { sku: "B", quantity: 1 }, { sku: "C", quantity: 9 }, { sku: "D", quantity: 1 }, { sku: "ZZ", quantity: 1, name: "Eski ürün" }],
      catalog,
    );
    expect(u).toEqual([
      { sku: "B", name: "CR2450 · 6'li", reason: "out_of_stock" },
      { sku: "C", name: "CR1616 · 6'li", reason: "limited", available: 5 },
      { sku: "D", name: "AG13 · 12'li", reason: "not_sold" },
      { sku: "ZZ", name: "Eski ürün", reason: "not_sold" },
    ]);
  });
});

describe("unavailableMessage", () => {
  it("is one Turkish sentence that names the products", () => {
    const msg = unavailableMessage([
      { sku: "B", name: "CR2450 · 6'li", reason: "out_of_stock" },
      { sku: "C", name: "CR1616 · 6'li", reason: "limited", available: 5 },
      { sku: "D", name: "AG13 · 12'li", reason: "not_sold" },
    ]);
    expect(msg).toBe("CR2450 · 6'li stokta yok; AG13 · 12'li şu an satışta değil; CR1616 · 6'li için en fazla 5 paket alınabilir. Sepeti güncelleyip tekrar deneyin.");
    expect(msg).not.toMatch(/Sepet boş/);
  });
  it("notes a flagged line briefly", () => {
    expect(lineNote({ sku: "B", name: "x", reason: "out_of_stock" })).toBe("Stokta yok");
    expect(lineNote({ sku: "C", name: "x", reason: "limited", available: 2 })).toBe("En fazla 2 paket");
  });
});

describe("applyAvailabilityTo", () => {
  const items = [
    { product: { sku: "A" }, quantity: 2 },
    { product: { sku: "B" }, quantity: 1 },
    { product: { sku: "C" }, quantity: 9 },
    { product: { sku: "D" }, quantity: 1 },
  ];
  it("removes unsellable lines, lowers limited ones, leaves the rest alone", () => {
    const out = applyAvailabilityTo(items, [
      { sku: "B", name: "", reason: "out_of_stock" },
      { sku: "C", name: "", reason: "limited", available: 5 },
      { sku: "D", name: "", reason: "not_sold" },
    ]);
    expect(out).toEqual([{ product: { sku: "A" }, quantity: 2 }, { product: { sku: "C" }, quantity: 5 }]);
  });
  it("never raises a quantity, and removes a limited line with nothing left", () => {
    expect(applyAvailabilityTo(items, [{ sku: "A", name: "", reason: "limited", available: 9 }])[0].quantity).toBe(2);
    expect(applyAvailabilityTo(items, [{ sku: "C", name: "", reason: "limited", available: 0 }]).some((i) => i.product.sku === "C")).toBe(false);
  });
});

describe("resolveLines (the 409 contract of /api/quote, /api/orders and /api/payments/iyzico/init)", () => {
  const products = [
    { sku: "A", model: "CR2032", packSize: 6, inStock: true, price: 55 },
    { sku: "B", model: "CR2450", packSize: 6, inStock: false, price: 129 },
    { sku: "C", model: "CR1616", packSize: 6, inStock: true, maxQuantity: 5, price: 99 },
  ];
  beforeEach(() => {
    vi.resetModules();
    vi.doMock("@/lib/catalog", () => ({ getCatalogBySkus: async (skus: string[]) => products.filter((p) => skus.includes(p.sku)) }));
  });

  it("returns the lines untouched when every one is buyable", async () => {
    const { resolveLines } = await import("@/lib/resolveLines");
    const r = await resolveLines([{ sku: "A", quantity: 2 }, { sku: "C", quantity: 5 }]);
    expect("lines" in r && r.lines.map((l) => [l.product.sku, l.quantity])).toEqual([["A", 2], ["C", 5]]);
  });
  it("answers 409 with the list instead of dropping or reducing a line", async () => {
    const { resolveLines } = await import("@/lib/resolveLines");
    const r = await resolveLines([{ sku: "A", quantity: 1 }, { sku: "B", quantity: 1 }, { sku: "C", quantity: 8 }, { sku: "NOPE", quantity: 1 }]);
    if (!("conflict" in r)) throw new Error("expected a conflict");
    expect(r.conflict.status).toBe(409);
    const body = await r.conflict.json();
    expect(body.unavailable.map((u: { sku: string; reason: string; available?: number }) => [u.sku, u.reason, u.available])).toEqual([
      ["B", "out_of_stock", undefined],
      ["C", "limited", 5],
      ["NOPE", "not_sold", undefined],
    ]);
    expect(body.error).toContain("CR2450 · 6'li stokta yok");
  });
});
