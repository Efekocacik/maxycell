import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import { products, getProduct, productsInCategory } from "@/data/products";
import { categories } from "@/data/categories";
import { provinceCode, provinceName, provinces } from "@/data/provinces";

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
