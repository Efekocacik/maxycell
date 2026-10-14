import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { existsSync } from "node:fs";
import path from "node:path";
import { products } from "@/data/products";

/**
 * The pack photos feed the intro, hero, cards, cart, footer, product pages, WooCommerce sync and the link preview.
 * Whatever is done to them (scripts/enhance-images.mjs), every file must stay in place, keep its transparency and its
 * proportions, or a layout somewhere breaks.
 */
const dir = (slug: string) => path.resolve("public/products", slug);
const SIZES = { lg: 1200, md: 640, sm: 320 } as const;

describe("product photos", () => {
  const slugs = [...new Set(products.map((p) => p.slug))];

  it("every product has all twelve files", () => {
    for (const slug of slugs) {
      for (const stem of ["front-cut", "back-cut", "front", "back"]) {
        for (const size of Object.keys(SIZES)) expect(existsSync(path.join(dir(slug), `${stem}-${size}.webp`)), `${slug}/${stem}-${size}`).toBe(true);
      }
    }
  });

  it("cut-outs keep their transparency and a consistent size ladder", async () => {
    for (const slug of slugs) {
      for (const side of ["front-cut", "back-cut"]) {
        const m = Object.fromEntries(await Promise.all(Object.keys(SIZES).map(async (s) => [s, await sharp(path.join(dir(slug), `${side}-${s}.webp`)).metadata()])));
        for (const s of Object.keys(SIZES)) expect(m[s].hasAlpha, `${slug}/${side}-${s} alpha`).toBe(true);
        expect(m.lg.width!, `${slug}/${side} lg width`).toBeLessThanOrEqual(SIZES.lg);
        // same proportions at every size (within a pixel of rounding), so object-contain layouts never shift
        const ratio = m.lg.width! / m.lg.height!;
        for (const s of ["md", "sm"]) expect(Math.abs(m[s].width! / m[s].height! - ratio), `${slug}/${side}-${s} ratio`).toBeLessThan(0.01);
      }
    }
  });

  it("the enhancement is visible: the pack face is not a flat grey veil", async () => {
    const { data, info } = await sharp(path.join(dir("cr2032"), "front-cut-lg.webp")).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const ys: number[] = [];
    for (let i = 0; i < info.width * info.height; i += 7) if (data[i * 4 + 3] > 250) ys.push(0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]);
    ys.sort((a, b) => a - b);
    const q = (p: number) => ys[Math.floor(ys.length * p)];
    expect(q(0.9)).toBeGreaterThan(225); // bright card face
    expect(q(0.05)).toBeLessThan(45); // real darks
    expect(q(0.99) - q(0.05)).toBeGreaterThan(200); // wide tonal range
  });
});
