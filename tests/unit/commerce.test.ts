import { describe, expect, it } from "vitest";
import { validateCheckout } from "@/lib/validate";
import { shippingFor, codFeeFor, PAYMENT_METHODS } from "@/lib/shipping";
import { matchRemote, mergeWooIntoCatalog, type WooProduct } from "@/lib/woocommerce";
import { products } from "@/data/products";

const good = {
  customer: { firstName: "Ayşe", lastName: "Yılmaz", email: "ayse@example.com", phone: "0532 111 22 33" },
  address: { line1: "Deneme Mah. Pil Sok. No:5 D:3", district: "Kadıköy", city: "İstanbul", postcode: "34710" },
  payment: "cod",
  consent: true,
  lines: [{ sku: "MXC-CR2032-6", quantity: 2 }],
};

describe("validateCheckout", () => {
  it("accepts a complete payload", () => {
    const v = validateCheckout(good);
    expect(v.ok).toBe(true);
    if (v.ok) {
      expect(v.payload.customer.phone).toBe("0532 111 22 33");
      expect(v.payload.lines).toEqual([{ sku: "MXC-CR2032-6", quantity: 2 }]);
    }
  });
  it("reports every missing field", () => {
    const v = validateCheckout({ payment: "cod", lines: [] });
    expect(v.ok).toBe(false);
    if (!v.ok) expect(Object.keys(v.errors).sort()).toEqual(["city", "consent", "district", "email", "firstName", "lastName", "line1", "lines", "phone"]);
  });
  it("requires the contract consent", () => {
    const v = validateCheckout({ ...good, consent: false });
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.errors.consent).toBeDefined();
  });
  it("rejects unknown payment methods and clamps quantities", () => {
    const v = validateCheckout({ ...good, payment: "bitcoin", lines: [{ sku: "X", quantity: 500 }, { sku: "", quantity: 1 }] });
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.errors.payment).toBeDefined();
    const w = validateCheckout({ ...good, lines: [{ sku: "X", quantity: 500 }] });
    if (w.ok) expect(w.payload.lines[0].quantity).toBe(99);
  });
});

describe("shipping rules", () => {
  it("applies the free-shipping threshold and COD fee", () => {
    expect(shippingFor(0)).toBe(0);
    expect(shippingFor(100)).toBeGreaterThan(0);
    expect(shippingFor(10_000)).toBe(0);
    expect(codFeeFor("cod")).toBe(codFeeFor("cod_card"));
    expect(codFeeFor("bacs")).toBe(0);
    expect(codFeeFor("card")).toBe(0);
  });
  it("defines all four payment methods", () => {
    expect(PAYMENT_METHODS.map((m) => m.id)).toEqual(["cod", "cod_card", "card", "bacs"]);
  });
});

describe("WooCommerce matching", () => {
  const remote: WooProduct[] = [
    { id: 1, name: "Maxycell CR2032 3V Lityum Düğme Pil – 6 Adet", slug: "a", sku: "B000", price: "55", regular_price: "55", sale_price: "", stock_status: "instock", images: [], categories: [] },
    { id: 2, name: "Maxycell CR2032 CR2025 CR2016 Karışık 3V – 6 Adet", slug: "b", sku: "B001", price: "99", regular_price: "99", sale_price: "", stock_status: "instock", images: [], categories: [] },
    { id: 3, name: "Maxycell 4LR44 6V Alkalin Pil – 5 Adet", slug: "c", sku: "B002", price: "140", regular_price: "140", sale_price: "", stock_status: "outofstock", images: [], categories: [] },
    { id: 4, name: "Maxycell LR1 1.5V Alkalin Pil – 5 Adet", slug: "d", sku: "MXC-LR1-5", price: "99", regular_price: "120", sale_price: "99", stock_status: "instock", images: [], categories: [] },
  ];
  const by = (sku: string) => products.find((p) => p.sku === sku)!;

  it("matches by SKU first, then by model code, skipping mixed packs", () => {
    expect(matchRemote(by("MXC-LR1-5"), remote)?.id).toBe(4);
    expect(matchRemote(by("MXC-CR2032-6"), remote)?.id).toBe(1);
    expect(matchRemote(by("MXC-CR2025-6"), remote)).toBeUndefined();
  });
  it("does not confuse 4LR44 with LR44-style codes", () => {
    expect(matchRemote(by("MXC-4LR44-5"), remote)?.id).toBe(3);
    expect(matchRemote(by("MXC-AG13-12"), remote)).toBeUndefined();
  });
  it("overlays price, stock and id onto the local catalog", () => {
    const merged = mergeWooIntoCatalog(products, remote);
    const cr = merged.find((p) => p.sku === "MXC-CR2032-6")!;
    expect(cr.wooId).toBe(1);
    expect(cr.price).toBe(55);
    const lr44 = merged.find((p) => p.sku === "MXC-4LR44-5")!;
    expect(lr44.inStock).toBe(false);
    const lr1 = merged.find((p) => p.sku === "MXC-LR1-5")!;
    expect(lr1.compareAtPrice).toBe(120);
    expect(merged.find((p) => p.sku === "MXC-AG13-12")!.wooId).toBeUndefined();
  });
});
