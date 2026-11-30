import { describe, expect, it } from "vitest";
import { validateCheckout } from "@/lib/validate";
import { shippingFor, codFeeFor, PAYMENT_METHODS } from "@/lib/shipping";
import { bindingReport, matchRemote, mergeWooIntoCatalog, titlePackSize, type WooProduct } from "@/lib/woocommerce";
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

  const woo = (id: number, name: string, sku = `S${id}`): WooProduct => ({ id, name, slug: `p${id}`, sku, price: "85", regular_price: "85", sale_price: "", stock_status: "instock", images: [], categories: [] });

  it("never binds a 6-pack to a 5-piece store product", () => {
    const five = woo(8430, "Maxycell CR1220 3V Lityum Düğme Pil – 5 Adet", "00224");
    expect(by("MXC-CR1220-6").packSize).toBe(6);
    expect(matchRemote(by("MXC-CR1220-6"), [five])).toBeUndefined();
    // …and the product stays unbound in the catalog instead of selling the wrong pack
    expect(mergeWooIntoCatalog(products, [five]).find((p) => p.sku === "MXC-CR1220-6")!.wooId).toBeUndefined();
  });
  it("binds the title whose count equals the pack size, whatever the order", () => {
    const five = woo(1, "Maxycell CR1220 3V Lityum Düğme Pil – 5 Adet");
    const six = woo(2, "Maxycell CR1220 3V Lityum Düğme Pil – 6 Adet");
    expect(matchRemote(by("MXC-CR1220-6"), [five, six])?.id).toBe(2);
    expect(matchRemote(by("MXC-CR1220-6"), [six, five])?.id).toBe(2);
  });
  it("reads the count as a whole number (12 Adet is not 2 Adet)", () => {
    expect(matchRemote(by("MXC-AG6-12"), [woo(1, "Maxycell 371 AG6 1.5V Alkalin Düğme Pil – 12 Adet")])?.id).toBe(1);
    expect(matchRemote(by("MXC-AG6-12"), [woo(1, "Maxycell AG6 1.5V Alkalin Düğme Pil – 2 Adet")])).toBeUndefined();
  });
  it("lets a title without a count bind, since nothing contradicts the pack size", () => {
    expect(matchRemote(by("MXC-CR1220-6"), [woo(7, "Maxycell CR1220 3V Lityum Düğme Pil")])?.id).toBe(7);
  });
  it("a hand-set store id wins over the title, and an unknown id falls back to the title", () => {
    const renamed = woo(99, "CR2032 pil"); // lost "Maxycell": the title can't bind it any more
    const titled = woo(1, "Maxycell CR2032 3V Lityum Düğme Pil – 6 Adet");
    expect(matchRemote(by("MXC-CR2032-6"), [titled, renamed])?.id).toBe(1);
    expect(matchRemote(by("MXC-CR2032-6"), [titled, renamed], { "MXC-CR2032-6": 99 })?.id).toBe(99);
    expect(matchRemote(by("MXC-CR2032-6"), [titled], { "MXC-CR2032-6": 99 })?.id).toBe(1);
  });
  it("reports unbound models and store products nobody claimed", () => {
    const r = bindingReport(products, [woo(1, "Maxycell CR2032 3V Lityum Düğme Pil – 6 Adet"), woo(2, "Maxycell CR1130 3V Lityum Düğme Pil – 6 Adet")]); // CR1130: a model the site does not list
    expect(r.boundSkus).toEqual(["MXC-CR2032-6"]);
    expect(r.unboundSkus).toHaveLength(products.length - 1);
    // id, store SKU and title: enough to find a newly added product on the store.
    expect(r.unmatchedStore).toEqual([{ id: 2, sku: "S2", name: "Maxycell CR1130 3V Lityum Düğme Pil – 6 Adet", inStock: true }]);
  });
});

describe("store titles as teknokalite.com writes them (2026-11-27)", () => {
  const by = (sku: string) => products.find((p) => p.sku === sku)!;
  const woo = (id: number, name: string): WooProduct => ({ id, name, slug: `s${id}`, sku: `X${id}`, price: "90", regular_price: "90", sale_price: "", stock_status: "instock", images: [], categories: [] });
  it("reads the piece count however the title spells it", () => {
    expect(titlePackSize("Maxycell CR2032 3V Lityum Düğme Pil – 6 Adet")).toBe(6);
    expect(titlePackSize("Maxycell 12 x AG13 LR44 1.5 V Alkalin Düğme Pil")).toBe(12);
    expect(titlePackSize("MaxyCell AG13 LR44 Alkalin Düğme Pil 1.5V 36&#8217;lı (3 Kart) A76 L1154 357A")).toBe(36);
    expect(titlePackSize("MaxyCell CR2032 Lityum Düğme Pil 3V 12’li (2 Kart) DL2032")).toBe(12);
    expect(titlePackSize("MaxyCell CR2430 Lityum Düğme Pil 3V 30&#8217;lu (5 Kart)")).toBe(30);
    expect(titlePackSize("Maxycell 6 adet 1632 CR1632 DL1632 3V Lityum Madeni Para Pilleri")).toBe(6);
    expect(titlePackSize("Maxycell 4LR44 6V Alkalin Pil")).toBeUndefined();
  });

  it("never sells the 3-card AG13 pack (36 pieces, 190 TL) as the 12-piece card", () => {
    const remote = [
      woo(10530, "MaxyCell AG13 LR44 Alkalin Düğme Pil 1.5V 36&#8217;lı (3 Kart) A76 L1154 357A"),
      woo(8398, "Maxycell AG13 LR44 1.5V Alkalin Düğme Pil – 48 Adet"),
      woo(8379, "Maxycell 12 x AG13 LR44 1.5 V Alkalin Düğme Pil"),
    ];
    expect(matchRemote(by("MXC-AG13-12"), remote)?.id).toBe(8379);
    expect(matchRemote(by("MXC-AG13-12"), remote.slice(0, 2))).toBeUndefined();
  });

  it("does not let a count-less multi-card title stand in for a single card", () => {
    expect(matchRemote(by("MXC-AG13-12"), [woo(1, "MaxyCell AG13 LR44 Alkalin Düğme Pil (3 Kart)")])).toBeUndefined();
  });
});
