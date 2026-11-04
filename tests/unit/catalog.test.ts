import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import { products, getProduct, productsInCategory } from "@/data/products";
import { categories } from "@/data/categories";
import { provinceCode, provinceName, provinces } from "@/data/provinces";
import { bindingReport, mergeWooIntoCatalog, type WooProduct } from "@/lib/woocommerce";

describe("catalog data", () => {
  it("has 18 products with unique SKUs and slugs", () => {
    expect(products).toHaveLength(18);
    expect(new Set(products.map((p) => p.sku)).size).toBe(18);
    expect(new Set(products.map((p) => p.slug)).size).toBe(18);
  });
  it("every product belongs to a known category and has positive price", () => {
    const slugs = new Set(categories.map((c) => c.slug));
    for (const p of products) {
      expect(slugs.has(p.category)).toBe(true);
      expect(p.price).toBeGreaterThan(0);
      expect(p.packSize).toBeGreaterThan(0);
    }
  });
  it("ships both images for every product", () => {
    for (const p of products) {
      for (const img of [p.images.front, p.images.back]) {
        expect(existsSync(path.join("public", img))).toBe(true);
        expect(existsSync(path.join("public", img.replace("-lg", "-sm")))).toBe(true);
      }
    }
  });
  it("lookups work", () => {
    expect(getProduct("cr2032")?.model).toBe("CR2032");
    expect(productsInCategory("lityum-dugme")).toHaveLength(8);
    expect(productsInCategory("alkalin-dugme")).toHaveLength(6);
    expect(productsInCategory("ozel-alkalin")).toHaveLength(4);
  });
});

describe("provinces", () => {
  it("has 81 provinces with WooCommerce codes", () => {
    expect(provinces).toHaveLength(81);
    expect(provinceCode("İstanbul")).toBe("TR34");
    expect(provinceCode("istanbul")).toBe("TR34");
    expect(provinceCode("TR06")).toBe("TR06");
    expect(provinceName("TR35")).toBe("İzmir");
    expect(provinceCode("Atlantis")).toBe("");
  });
});

/**
 * The Maxycell range of the live store as of 4 Kasım 2026 (titles, ids and stock as the public Store API returned them).
 * Store SKUs are Amazon/barcode numbers that never equal ours, so every binding below comes from the title alone: a title
 * edit at the store that unbinds a model must show up here, in the health report and in the log, never silently.
 */
describe("binding against the live store titles", () => {
  const row = (id: number, name: string, stock: WooProduct["stock_status"] = "instock"): WooProduct => ({
    id, name, slug: `s${id}`, sku: `X${id}`, price: "100", regular_price: "100", sale_price: "", stock_status: stock, images: [], categories: [],
  });
  const store: WooProduct[] = [
    row(9567, "Maxycell CR2032 3V Lityum Düğme Pil – 6 Adet"),
    row(9386, "Maxycell CR2032 CR2025 CR2016 Karışık 3V Lityum Düğme Pil – 6 Adet"),
    row(9187, "Maxycell LR754 AG5 1.5V Alkalin Düğme Pil – 12 Adet"),
    row(9150, "Maxycell LR621 AG1 1.5V Alkalin Düğme Pil – 12 Adet"),
    row(9003, "Maxycell CR1616 3V Lityum Düğme Pil – 6 Adet"),
    row(8979, "Maxycell CR2025 3V Lityum Düğme Pil – 6 Adet"),
    row(8970, "Maxycell CR1225 3V Lityum Düğme Pil – 6 Adet"),
    row(8956, "Maxycell LR41 AG3 1.5V Alkalin Düğme Pil – 12 Adet"),
    row(8949, "Maxycell 377 AG4 1.5V Alkalin Düğme Pil – 12 Adet"),
    row(8942, "Maxycell 371 AG6 1.5V Alkalin Düğme Pil – 12 Adet"),
    row(8430, "Maxycell CR1220 3V Lityum Düğme Pil – 5 Adet"),
    row(8419, "Maxycell LR41 AG3 1.5V Alkalin Düğme Pil – 24 Adet"),
    row(8356, "Maxycell 23A 12V Alkalin Pil – 5 Adet", "outofstock"),
    row(8329, "Maxycell CR927 3V Lityum Düğme Pil – 6 Adet"),
    row(8306, "Maxycell 4LR44 6V Alkalin Pil – 5 Adet"),
    row(8298, "Maxycell LR1 1.5V Alkalin Pil – 5 Adet", "outofstock"),
    row(8267, "Maxycell CR1620 3V Lityum Düğme Pil – 6 Adet"),
    row(8257, "Maxycell CR2450 3V Lityum Düğme Pil – 6 Adet", "outofstock"),
  ];

  it("has the 18 titles the fixture claims", () => {
    expect(store).toHaveLength(18);
  });
  it("binds exactly these nine models; CR1220 stays out because the store sells 5 pieces", () => {
    const { boundSkus } = bindingReport(products, store);
    expect([...boundSkus].sort()).toEqual(
      ["MXC-23A-5", "MXC-4LR44-5", "MXC-AG6-12", "MXC-CR1616-6", "MXC-CR1620-6", "MXC-CR2025-6", "MXC-CR2032-6", "MXC-CR2450-6", "MXC-LR1-5"],
    );
  });
  it("leaves the other nine unbound", () => {
    const { unboundSkus } = bindingReport(products, store);
    expect([...unboundSkus].sort()).toEqual(
      ["MXC-27A-5", "MXC-AG10-12", "MXC-AG12-12", "MXC-AG13-12", "MXC-AG7-12", "MXC-AG9-12", "MXC-CR1220-6", "MXC-CR1632-6", "MXC-CR2430-6"],
    );
  });
  it("lists the store products no model claims, among them the mixed pack and the 5-piece CR1220", () => {
    const ids = bindingReport(products, store).unmatchedStore.map((r) => r.id).sort((a, b) => a - b);
    expect(ids).toEqual([8329, 8419, 8430, 8949, 8956, 8970, 9150, 9187, 9386]);
  });
  it("carries the store's stock onto the bound models", () => {
    const merged = mergeWooIntoCatalog(products, store);
    const stock = (sku: string) => merged.find((p) => p.sku === sku)!.inStock;
    expect(stock("MXC-CR2032-6")).toBe(true);
    expect(stock("MXC-CR2450-6")).toBe(false);
    expect(stock("MXC-23A-5")).toBe(false);
    expect(stock("MXC-LR1-5")).toBe(false);
  });
});
