import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { allProducts, packProducts, packsOf, products, WOO_ID_OVERRIDES } from "@/data/products";
import { bindCatalog, bindingReport, duplicateOverrideIds, matchRemote, mergeWooIntoCatalog, type WooProduct } from "@/lib/woocommerce";
import { cardRange, countListedModels, countListedSets, countModels, countSuffix, defaultOption, withSuffix, listingPrice, modelFromPrice, modelInStock, modelListed, optionState, packLabel, pickOption, productHref, shortName, summarizePacks } from "@/lib/packs";
import { findUnavailable } from "@/lib/availability";
import type { Product } from "@/lib/types";

const sku = (s: string) => allProducts.find((p) => p.sku === s)!;
/** The special sizes: 5 pieces a card, packs of 10 / 15 / 20 / 25. */
const FIVE_PER_CARD = ["23A", "27A", "4LR44", "LR1"];
const MODELS_WITH_PACKS = [
  "CR2032", "CR2025", "CR2450", "CR2430", "CR1632", "CR1620", "CR1616", "CR1220", "CR1225", "CR2016", "CR927",
  "AG13", "AG10", "AG12", "AG9", "AG7", "AG6", "AG5", "AG4", "AG3", "AG1",
  ...FIVE_PER_CARD,
];
/** One option each, no pack selector: the mixed sets. */
const SINGLE_OPTION = ["karisik-cr2032-cr2025-cr2016", "karisik-27a-cr2430"];

describe("pack data", () => {
  it("keeps the 18 original models and their single-card SKUs exactly as they were, with the 27 Kasım models and sets added", () => {
    expect(products.map((p) => p.sku)).toEqual([
      "MXC-CR2032-6", "MXC-CR2025-6", "MXC-CR2450-6", "MXC-CR2430-6", "MXC-CR1632-6", "MXC-CR1620-6", "MXC-CR1616-6", "MXC-CR1220-6",
      "MXC-CR1225-6", "MXC-CR2016-6", "MXC-CR927-6",
      "MXC-AG13-12", "MXC-AG10-12", "MXC-AG12-12", "MXC-AG9-12", "MXC-AG7-12", "MXC-AG6-12",
      "MXC-AG5-12", "MXC-AG4-12", "MXC-AG3-12", "MXC-AG1-12",
      "MXC-23A-5", "MXC-27A-5", "MXC-4LR44-5", "MXC-LR1-5",
      "MXC-SET-CR2032-CR2025-CR2016-6", "MXC-SET-27A-CR2430",
    ]);
    expect(countModels(products)).toBe(MODELS_WITH_PACKS.length);
  });
  it("offers 2–5 cards of every model (CR 6, AG 12, special sizes 5 pieces a card), none of the sets", () => {
    expect(packProducts).toHaveLength(MODELS_WITH_PACKS.length * 4);
    for (const model of MODELS_WITH_PACKS) {
      const options = packsOf(model.toLowerCase());
      expect(options.map((o) => o.cards)).toEqual([1, 2, 3, 4, 5]);
      const perCard = FIVE_PER_CARD.includes(model) ? 5 : model.startsWith("CR") ? 6 : 12;
      for (const o of options) {
        expect(o.piecesPerCard).toBe(perCard);
        expect(o.packSize).toBe(perCard * o.cards!);
        expect(o.sku).toBe(`MXC-${model}-${o.packSize}`);
        expect(o.group).toBe(model.toLowerCase());
      }
    }
    for (const slug of SINGLE_OPTION) {
      expect(packsOf(slug), slug).toHaveLength(1);
      expect(packsOf(slug)[0].cards).toBeUndefined();
      expect(packsOf(slug)[0].group).toBeUndefined();
    }
    expect(products).toHaveLength(MODELS_WITH_PACKS.length + SINGLE_OPTION.length);
  });
  it("never gives a mixed set a pack selector", () => {
    const sets = products.filter((p) => p.set);
    expect(sets.map((p) => p.slug)).toEqual(["karisik-cr2032-cr2025-cr2016", "karisik-27a-cr2430"]);
    for (const p of sets) {
      expect(packsOf(p.slug)).toEqual([p]);
      expect(packProducts.some((x) => x.slug === p.slug)).toBe(false);
    }
  });
  it("has unique SKUs across single cards and packs", () => {
    expect(new Set(allProducts.map((p) => p.sku)).size).toBe(allProducts.length);
    // 27 listing faces (25 models, 2 sets) + 4 packs (2–5 cards) of each of the 25 models.
    expect(allProducts).toHaveLength(27 + 100);
  });
  it("reuses the model's slug and photos for its packs (one product page, no new image files)", () => {
    for (const p of packProducts) {
      const model = products.find((m) => m.slug === p.slug)!;
      expect(p.images).toEqual(model.images);
      expect(p.featured).toBeFalsy();
    }
  });
  it("prices packs on the store's ladder until the store answers", () => {
    expect(packsOf("cr2032").map((o) => o.price)).toEqual([90, 140, 190, 240, 290]);
    expect(packsOf("ag13").map((o) => o.price)).toEqual([90, 140, 190, 240, 290]);
  });
  it("gives the 5-per-card models packs of 10 / 15 / 20 / 25 with their own SKUs, names and links", () => {
    for (const model of FIVE_PER_CARD) {
      const options = packsOf(model.toLowerCase());
      expect(options.map((o) => o.sku), model).toEqual([5, 10, 15, 20, 25].map((n) => `MXC-${model}-${n}`));
      expect(options.map((o) => o.packSize), model).toEqual([5, 10, 15, 20, 25]);
      expect(options.every((o) => o.piecesPerCard === 5 && o.category === "ozel-alkalin"), model).toBe(true);
    }
    expect(sku("MXC-23A-10").name).toBe("Maxycell 23A 12V Alkalin Pil · 2 kart (10 adet)");
    expect(shortName(sku("MXC-4LR44-25"))).toBe("4LR44 · 5 kart (25 adet)");
    expect(packLabel(sku("MXC-LR1-15"))).toBe("3 kart (15 adet)");
    expect(productHref(sku("MXC-27A-20"))).toBe("/urunler/27a?kart=4");
    // The single card keeps its old SKU and name.
    expect(sku("MXC-23A-5")).toMatchObject({ cards: 1, group: "23a", name: "Maxycell 23A 12V Alkalin Pil · 5'li" });
  });
  it("seeds the 5-per-card packs with the store's prices of 30 Kasım 2026, not the CR / AG ladder", () => {
    const packPrices = (slug: string) => packsOf(slug).slice(1).map((o) => o.price);
    expect(packPrices("23a")).toEqual([175, 265, 355, 445]);
    expect(packPrices("27a")).toEqual([180, 270, 360, 450]);
    expect(packPrices("lr1")).toEqual([190, 280, 370, 460]);
    expect(packPrices("4lr44")).toEqual([220, 310, 400, 490]);
    // The single cards keep their own bundled prices.
    expect(packsOf("4lr44")[0].price).toBe(140);
    // A bigger pack never costs less than a smaller one. (Per piece the store's 23A packs get slightly dearer with every
    // card, 17,50 → 17,80 TL: these are the store's figures, copied as they are.)
    for (const model of MODELS_WITH_PACKS) {
      const options = packsOf(model.toLowerCase());
      for (let i = 1; i < options.length; i++) expect(options[i].price, options[i].sku).toBeGreaterThan(options[i - 1].price);
    }
  });
});

describe("hand-set store ids", () => {
  it("never names one store id for two SKUs", () => {
    expect(duplicateOverrideIds(WOO_ID_OVERRIDES)).toEqual([]);
  });
  it("only names SKUs the site sells", () => {
    for (const s of Object.keys(WOO_ID_OVERRIDES)) expect(sku(s), s).toBeDefined();
  });
  it("binds the 35 packs on the store, the single cards whose titles need help and the mixed set", () => {
    expect(Object.keys(WOO_ID_OVERRIDES).filter((s) => (sku(s).cards ?? 1) > 1)).toHaveLength(35);
    expect(Object.fromEntries(Object.entries(WOO_ID_OVERRIDES).filter(([s]) => (sku(s).cards ?? 1) === 1))).toEqual({
      "MXC-AG13-12": 8379,
      "MXC-CR927-6": 8329, // CR1225's 8970 left the store (404) and is no longer named here
      "MXC-AG5-12": 9187, "MXC-AG4-12": 8949, "MXC-AG3-12": 8956, "MXC-AG1-12": 9150,
      "MXC-SET-CR2032-CR2025-CR2016-6": 9386,
    });
    // The 24-piece AG3 product is the 2-card pack, never the single card.
    expect(WOO_ID_OVERRIDES["MXC-AG3-24"]).toBe(8419);
  });
  it("finds duplicates in a table that has them", () => {
    expect(duplicateOverrideIds({ A: 1, B: 2, C: 1 })).toEqual([{ id: 1, skus: ["A", "C"] }]);
  });
});

/** The Maxycell range on teknokalite.com as the public Store API returned it on 27 Kasım 2026 (titles, prices, stock). */
const row = (id: number, name: string, price: number, stock: WooProduct["stock_status"] = "instock"): WooProduct => ({
  id, name, slug: `s${id}`, sku: `X${id}`, price: String(price), regular_price: String(price), sale_price: "", stock_status: stock, images: [], categories: [],
});
const liveStore: WooProduct[] = [
  row(8257, "Maxycell CR2450 3V Lityum Düğme Pil – 6 Adet", 90),
  row(8267, "Maxycell CR1620 3V Lityum Düğme Pil – 6 Adet", 90),
  row(8278, "Maxycell 24 Adet AG13 LR44 Alkalin Düğme Pil 1.5V Uzun Ömürlü Güvenilir CR44 SR44 303 357 675", 140, "outofstock"),
  row(8379, "Maxycell 12 x AG13 LR44 1.5 V Alkalin Düğme Pil", 90, "outofstock"),
  row(8398, "Maxycell AG13 LR44 1.5V Alkalin Düğme Pil – 48 Adet", 240),
  row(8430, "Maxycell CR1220 3V Lityum Düğme Pil – 6 Adet", 90),
  row(8447, "Maxycell 12 adet 1632 CR1632 DL1632 3V Lityum Madeni Para Pilleri", 140),
  row(8942, "Maxycell 371 AG6 1.5V Alkalin Düğme Pil – 12 Adet", 90),
  row(8963, "Maxycell LR57 AG7 1.5V Alkalin Düğme Pil – 12 Adet", 90, "outofstock"),
  row(8979, "Maxycell CR2025 3V Lityum Düğme Pil – 6 Adet", 90),
  row(8996, "Maxycell CR2430 3V Lityum Düğme Pil – 6 Adet", 90, "outofstock"),
  row(9003, "Maxycell CR1616 3V Lityum Düğme Pil – 6 Adet", 90),
  row(9567, "Maxycell CR2032 3V Lityum Düğme Pil – 6 Adet", 90),
  row(10495, "Maxycell AG9 LR45 LR936 1.5V Alkalin Düğme Pil – 12 Adet", 90),
  row(10496, "Maxycell AG10 LR1130 LR54 1.5V Alkalin Düğme Pil – 12 Adet", 90),
  row(10497, "Maxycell AG12 LR43 1.5V Alkalin Düğme Pil – 12 Adet", 90),
  row(10498, "Maxycell AG13 LR44 1.5V Alkalin Düğme Pil – 60 Adet", 290),
  row(10502, "MaxyCell CR2032 Lityum Düğme Pil 3V 12&#8217;li (2 Kart) DL2032 ECR2032 BR2032", 140),
  row(10504, "MaxyCell CR2032 Lityum Düğme Pil 3V 18&#8217;li (3 Kart) DL2032 ECR2032 BR2032", 190),
  row(10506, "MaxyCell CR2032 Lityum Düğme Pil 3V 24&#8217;lü (4 Kart) DL2032 ECR2032 BR2032", 240),
  row(10508, "MaxyCell CR2032 Lityum Düğme Pil 3V 30&#8217;lu (5 Kart) DL2032 ECR2032 BR2032", 290),
  row(10510, "MaxyCell CR2025 Lityum Düğme Pil 3V 12&#8217;li (2 Kart) DL2025 ECR2025 BR2025", 140),
  row(10512, "MaxyCell CR2025 Lityum Düğme Pil 3V 18&#8217;li (3 Kart) DL2025 ECR2025 BR2025", 190),
  row(10514, "MaxyCell CR2025 Lityum Düğme Pil 3V 24&#8217;lü (4 Kart) DL2025 ECR2025 BR2025", 240),
  row(10516, "MaxyCell CR2025 Lityum Düğme Pil 3V 30&#8217;lu (5 Kart) DL2025 ECR2025 BR2025", 290),
  row(10518, "MaxyCell CR1220 Lityum Düğme Pil 3V 12&#8217;li (2 Kart) DL1220 ECR1220 BR1220", 140),
  row(10520, "MaxyCell CR1220 Lityum Düğme Pil 3V 18&#8217;li (3 Kart) DL1220 ECR1220 BR1220", 190),
  row(10522, "MaxyCell CR2430 Lityum Düğme Pil 3V 12&#8217;li (2 Kart) DL2430 ECR2430 BR2430", 140),
  row(10524, "MaxyCell CR2430 Lityum Düğme Pil 3V 18&#8217;li (3 Kart) DL2430 ECR2430 BR2430", 190),
  row(10526, "MaxyCell CR2430 Lityum Düğme Pil 3V 24&#8217;lü (4 Kart) DL2430 ECR2430 BR2430", 240),
  row(10528, "MaxyCell CR2430 Lityum Düğme Pil 3V 30&#8217;lu (5 Kart) DL2430 ECR2430 BR2430", 290),
  row(10530, "MaxyCell AG13 LR44 Alkalin Düğme Pil 1.5V 36&#8217;lı (3 Kart) A76 L1154 357A", 190),
  row(10552, "MaxyCell AG6 LR920 Alkalin Düğme Pil 1.5V 24&#8217;lü (2 Kart) LR69 371 SR920", 140),
  row(10554, "MaxyCell AG6 LR920 Alkalin Düğme Pil 1.5V 36&#8217;lı (3 Kart) LR69 371 SR920", 190),
  row(10556, "MaxyCell AG7 LR927 Alkalin Düğme Pil 1.5V 24&#8217;lü (2 Kart) LR57 395 399 SR927", 140),
  row(10558, "MaxyCell AG7 LR927 Alkalin Düğme Pil 1.5V 36&#8217;lı (3 Kart) LR57 395 399 SR927", 190),
  row(10560, "MaxyCell AG10 LR1130 Alkalin Düğme Pil 1.5V 24&#8217;lü (2 Kart) LR54 389 390 189 SR1130", 140),
  row(10562, "MaxyCell AG10 LR1130 Alkalin Düğme Pil 1.5V 36&#8217;lı (3 Kart) LR54 389 390 189 SR1130", 190),
  row(10573, "Maxycell 6 adet 1632 CR1632 DL1632 3V Lityum Madeni Para Pilleri", 90),
  // The models and the set added on 27 Kasım 2026.
  row(8329, "Maxycell CR927 3V Lityum Düğme Pil – 6 Adet", 90),
  row(8419, "Maxycell LR41 AG3 1.5V Alkalin Düğme Pil – 24 Adet", 140),
  row(8949, "Maxycell 377 AG4 1.5V Alkalin Düğme Pil – 12 Adet", 90),
  row(8956, "Maxycell LR41 AG3 1.5V Alkalin Düğme Pil – 12 Adet", 90),
  row(8970, "Maxycell CR1225 3V Lityum Düğme Pil – 6 Adet", 90),
  row(9150, "Maxycell LR621 AG1 1.5V Alkalin Düğme Pil – 12 Adet", 90),
  row(9187, "Maxycell LR754 AG5 1.5V Alkalin Düğme Pil – 12 Adet", 90),
  row(9386, "Maxycell CR2032 CR2025 CR2016 Karışık 3V Lityum Düğme Pil – 6 Adet", 90),
  row(10532, "MaxyCell AG1 LR621 Alkalin Düğme Pil 1.5V 36&#8217;lı (3 Kart) LR60 364 SR621", 190),
  row(10536, "MaxyCell AG3 LR41 Alkalin Düğme Pil 1.5V 36&#8217;lı (3 Kart) 392 SR41 LR736", 190),
  row(10538, "MaxyCell AG3 LR41 Alkalin Düğme Pil 1.5V 48&#8217;li (4 Kart) 392 SR41 LR736", 240),
  row(10540, "MaxyCell AG3 LR41 Alkalin Düğme Pil 1.5V 60&#8217;lı (5 Kart) 392 SR41 LR736", 290),
  row(10542, "MaxyCell AG4 LR626 Alkalin Düğme Pil 1.5V 36&#8217;lı (3 Kart) LR66 377 SR626", 190),
  row(10544, "MaxyCell AG4 LR626 Alkalin Düğme Pil 1.5V 48&#8217;li (4 Kart) LR66 377 SR626", 240),
  row(10546, "MaxyCell AG4 LR626 Alkalin Düğme Pil 1.5V 60&#8217;lı (5 Kart) LR66 377 SR626", 290),
  row(10548, "MaxyCell AG5 LR754 Alkalin Düğme Pil 1.5V 24&#8217;lü (2 Kart) LR48 393 SR754", 140),
  row(10550, "MaxyCell AG5 LR754 Alkalin Düğme Pil 1.5V 36&#8217;lı (3 Kart) LR48 393 SR754", 190),
];

describe("binding the packs against the live store (27 Kasım 2026)", () => {
  const merged = mergeWooIntoCatalog(allProducts, liveStore, WOO_ID_OVERRIDES);
  const bound = (s: string) => merged.find((p) => p.sku === s)!;

  it("binds every pack by its hand-set id", () => {
    for (const [s, id] of Object.entries(WOO_ID_OVERRIDES)) expect(bound(s).wooId, s).toBe(id);
  });
  it("still binds the single cards by their titles", () => {
    expect(bound("MXC-CR2032-6").wooId).toBe(9567);
    expect(bound("MXC-CR2025-6").wooId).toBe(8979);
    expect(bound("MXC-CR2430-6").wooId).toBe(8996);
    expect(bound("MXC-CR1220-6").wooId).toBe(8430);
    expect(bound("MXC-CR1632-6").wooId).toBe(10573);
    expect(bound("MXC-AG10-12").wooId).toBe(10496);
    expect(bound("MXC-AG7-12").wooId).toBe(8963);
    expect(bound("MXC-AG6-12").wooId).toBe(8942);
    expect(bound("MXC-CR2450-6").wooId).toBe(8257);
    expect(bound("MXC-AG9-12").wooId).toBe(10495);
  });
  it("leaves packs the store does not sell unbound (they show as Yakında)", () => {
    for (const s of [
      "MXC-CR1220-24", "MXC-CR1220-30", "MXC-CR1632-18", "MXC-AG10-48", "MXC-AG6-60", "MXC-CR2450-12", "MXC-AG9-24",
      "MXC-CR927-12", "MXC-CR1225-30", "MXC-AG1-24", "MXC-AG4-24", "MXC-AG5-48",
    ]) {
      expect(bound(s).wooId, s).toBeUndefined();
    }
  });
  it("leaves CR2016 in every pack and the 27A + CR2430 set unbound: the store has no product for them", () => {
    for (const p of allProducts.filter((x) => x.slug === "cr2016" || x.slug === "karisik-27a-cr2430")) expect(bound(p.sku).wooId, p.sku).toBeUndefined();
  });
  it("binds the AG3 single card to the 12-piece product and the 24-piece one to its 2-card pack", () => {
    expect(bound("MXC-AG3-12").wooId).toBe(8956);
    expect(bound("MXC-AG3-24").wooId).toBe(8419);
    expect(bound("MXC-AG3-24").price).toBe(140);
  });
  it("carries the store's price and stock onto each pack", () => {
    expect(bound("MXC-CR2032-18").price).toBe(190);
    expect(bound("MXC-AG13-60").price).toBe(290);
    expect(bound("MXC-AG13-24").inStock).toBe(false);
    expect(bound("MXC-AG13-12").inStock).toBe(false);
    expect(bound("MXC-AG13-36").inStock).toBe(true);
    expect(bound("MXC-CR2430-6").inStock).toBe(false);
    expect(bound("MXC-CR2430-12").inStock).toBe(true);
  });
  it("binds no store product twice and claims all of them", () => {
    const ids = merged.filter((p) => p.wooId).map((p) => p.wooId);
    expect(new Set(ids).size).toBe(ids.length);
    const report = bindingReport(allProducts, liveStore, WOO_ID_OVERRIDES);
    expect(report.unmatchedStore).toEqual([]);
    expect(report.conflicts).toEqual([]);
    expect(report.boundSkus).toHaveLength(liveStore.length);
  });
});

describe("one store product, one SKU", () => {
  it("a store id written for two SKUs binds the first only and reports the second", () => {
    const overrides = { "MXC-CR2032-12": 10502, "MXC-CR2032-18": 10502 };
    const { bound, conflicts } = bindCatalog(allProducts, liveStore, overrides);
    expect(bound.get("MXC-CR2032-12")?.id).toBe(10502);
    expect(bound.has("MXC-CR2032-18")).toBe(false);
    expect(conflicts).toEqual([{ sku: "MXC-CR2032-18", id: 10502, boundTo: "MXC-CR2032-12" }]);
  });
  it("reports a conflicted pack as a conflict only, never as missing from the store", async () => {
    const { unboundWithId } = await import("@/lib/catalog");
    const overrides = { ...WOO_ID_OVERRIDES, "MXC-CR2032-18": 10502, "MXC-CR2032-24": 99999 };
    const merged = mergeWooIntoCatalog(allProducts, liveStore, overrides);
    const r = unboundWithId(merged, liveStore, overrides);
    // 10502 is on the store but already the 2-card pack's: a mistake in the table, not a product gone from the store.
    expect(r.conflicted).toEqual(["MXC-CR2032-18"]);
    expect(r.missing).toEqual(["MXC-CR2032-24"]);
    expect(bindCatalog(allProducts, liveStore, overrides).conflicts.map((c) => c.sku)).toEqual(["MXC-CR2032-18"]);
  });
  it("a title never claims a store product a hand-set id already took", () => {
    // Someone binds the 2-card pack to the single card's id by mistake: the single card must not sell it as well.
    const merged = mergeWooIntoCatalog(allProducts, liveStore, { "MXC-CR2032-12": 9567 });
    expect(merged.find((p) => p.sku === "MXC-CR2032-12")!.wooId).toBe(9567);
    expect(merged.find((p) => p.sku === "MXC-CR2032-6")!.wooId).toBeUndefined();
    const ids = merged.filter((p) => p.wooId).map((p) => p.wooId);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("a pack never binds by its title, only by its hand-set id", () => {
    expect(matchRemote(sku("MXC-CR2032-18"), liveStore)).toBeUndefined();
    expect(matchRemote(sku("MXC-AG13-48"), liveStore)).toBeUndefined();
    expect(matchRemote(sku("MXC-CR2032-18"), liveStore, WOO_ID_OVERRIDES)?.id).toBe(10504);
  });
});

describe("pack selector rules", () => {
  const opt = (cards: number, over: Partial<Product> = {}) => ({ ...sku(`MXC-CR2032-${cards * 6}`), ...over });
  const options = [opt(1, { inStock: false }), opt(2), opt(3), opt(4, { inStock: false, comingSoon: true }), opt(5)];

  it("shows each option as available, sold out or Yakında", () => {
    expect(options.map(optionState)).toEqual(["out_of_stock", "available", "available", "coming_soon", "available"]);
  });
  it("preselects the first pack that can be bought", () => {
    expect(defaultOption(options).cards).toBe(2);
    expect(defaultOption([opt(1, { inStock: false }), opt(2, { comingSoon: true, inStock: false })]).cards).toBe(1);
  });
  it("follows ?kart= for a pack that can be chosen, sold-out ones included", () => {
    expect(pickOption(options, "3").cards).toBe(3);
    expect(pickOption(options, "1").cards).toBe(1);
  });
  it("never preselects a Yakında pack or follows a malformed value", () => {
    expect(pickOption(options, "4").cards).toBe(2);
    for (const bad of [null, "", "9", "0", "3x", "-1", "../"]) expect(pickOption(options, bad).cards).toBe(2);
  });
  it("summarises a model for its listing card", () => {
    const info = summarizePacks(options);
    expect(info).toEqual({ options: 5, sellable: 4, inStock: true, fromPrice: 140 });
    const face = { ...options[0], packInfo: info };
    expect(modelListed(face)).toBe(true);
    expect(modelInStock(face)).toBe(true);
    expect(modelFromPrice(face)).toBe(140);
    const none = summarizePacks([opt(1, { comingSoon: true }), opt(2, { comingSoon: true })]);
    expect(none.sellable).toBe(0);
    expect(modelListed({ ...options[0], packInfo: none })).toBe(false);
  });
});

describe("listing card price", () => {
  const opt = (cards: number, over: Partial<Product> = {}) => ({ ...sku(`MXC-CR2032-${cards * 6}`), ...over });
  const face = (options: Product[]) => ({ ...options[0], packInfo: summarizePacks(options) });
  const soon = { comingSoon: true, inStock: false };

  it("shows the cheapest buyable pack with 'den when several packs are on the store", () => {
    const f = face([opt(1, { inStock: false }), opt(2), opt(3), opt(4, soon), opt(5)]);
    expect(listingPrice(f)).toEqual({ price: 140, from: true, options: 4 });
  });
  it("shows the pack's price, not the single card's placeholder, when the single card is Yakında and one pack is on the store", () => {
    const f = face([opt(1, { ...soon, price: 90 }), opt(2, soon), opt(3, { price: 190 }), opt(4, soon), opt(5, soon)]);
    expect(f.comingSoon).toBe(true);
    expect(listingPrice(f)).toEqual({ price: 190, from: true, options: 1 });
  });
  it("shows the single card's own price when it is the only option on the store", () => {
    const f = face([opt(1, { price: 95 }), opt(2, soon), opt(3, soon), opt(4, soon), opt(5, soon)]);
    expect(listingPrice(f)).toEqual({ price: 95, from: false, options: 1 });
  });
  it("keeps the special sizes on their own price", () => {
    expect(listingPrice(sku("MXC-23A-5"))).toEqual({ price: sku("MXC-23A-5").price, from: false, options: 1 });
  });
});

describe("pack names", () => {
  it("names the pack on cart lines, toasts and messages", () => {
    expect(shortName(sku("MXC-CR2032-18"))).toBe("CR2032 · 3 kart (18 adet)");
    expect(shortName(sku("MXC-AG13-60"))).toBe("AG13 · 5 kart (60 adet)");
    expect(shortName(sku("MXC-CR2032-6"))).toBe("CR2032 · 6'lı");
    expect(shortName(sku("MXC-23A-5"))).toBe("23A · 5'li");
    expect(packLabel(sku("MXC-AG10-24"))).toBe("2 kart (24 adet)");
  });
  it("puts the pack into the product name an order line carries", () => {
    expect(sku("MXC-CR2032-18").name).toBe("Maxycell CR2032 3V Lityum Pil · 3 kart (18 adet)");
    expect(sku("MXC-CR2032-6").name).toBe("Maxycell CR2032 3V Lityum Pil · 6'lı");
  });
  it("links a cart line back to its pack on the model page", () => {
    expect(productHref(sku("MXC-CR2032-18"))).toBe("/urunler/cr2032?kart=3");
    // The single card of a pack model is named too: the page's default can be a bigger pack (out-of-stock single card).
    expect(productHref(sku("MXC-CR2032-6"))).toBe("/urunler/cr2032?kart=1");
    expect(productHref(sku("MXC-23A-5"))).toBe("/urunler/23a?kart=1");
    // A mixed set has one option: the bare URL.
    expect(productHref(sku("MXC-SET-CR2032-CR2025-CR2016-6"))).toBe("/urunler/karisik-cr2032-cr2025-cr2016");
  });
  it("names the pack when a line cannot be bought", () => {
    const soon = { ...sku("MXC-CR2450-12"), comingSoon: true, inStock: false };
    expect(findUnavailable([{ sku: soon.sku, quantity: 1 }], [soon])).toEqual([{ sku: "MXC-CR2450-12", name: "CR2450 · 2 kart (12 adet)", reason: "not_sold" }]);
  });
});

describe("Turkish count suffix", () => {
  it("follows vowel harmony with how the number is read", () => {
    const cases: [number, string][] = [
      [1, "li"], [2, "li"], [3, "lü"], [4, "lü"], [5, "li"], [6, "lı"], [7, "li"], [8, "li"], [9, "lu"],
      [10, "lu"], [12, "li"], [18, "li"], [20, "li"], [24, "lü"], [30, "lu"], [36, "lı"], [40, "lı"], [48, "li"],
      [50, "li"], [60, "lı"], [70, "li"], [80, "li"], [90, "lı"], [100, "lü"], [1000, "li"],
    ];
    for (const [n, suffix] of cases) expect(countSuffix(n), String(n)).toBe(suffix);
    expect(withSuffix(6)).toBe("6'lı");
    expect(withSuffix(12)).toBe("12'li");
  });
  it("names every product with the right suffix: 6'lı CR cards, 12'li AG cards, 5'li special sizes", () => {
    expect(sku("MXC-CR927-6").name).toBe("Maxycell CR927 3V Lityum Pil · 6'lı");
    expect(sku("MXC-AG3-12").name).toBe("Maxycell AG3 1.5V Alkalin Pil · 12'li");
    expect(sku("MXC-27A-5").name).toBe("Maxycell 27A 12V Alkalin Pil · 5'li");
    expect(products.filter((p) => /'l[ıiuü]\b/.test(p.name)).every((p) => p.name.includes(withSuffix(p.packSize)))).toBe(true);
  });
});

describe("set labels", () => {
  it("names the CR set's real count and never invents one for the 27A + CR2430 set", () => {
    expect(shortName(sku("MXC-SET-CR2032-CR2025-CR2016-6"))).toBe("CR2032 + CR2025 + CR2016 · 6'lı");
    const set27 = sku("MXC-SET-27A-CR2430");
    expect(set27.countUnknown).toBe(true);
    expect(packLabel(set27)).toBe("karışık set");
    expect(set27.name).not.toMatch(/\d+'l/);
  });
  it("writes card ranges from the options the store sells", () => {
    expect(cardRange([1, 2, 3, 4, 5])).toBe("1–5");
    expect(cardRange([1, 2])).toBe("1–2");
    expect(cardRange([1, 3])).toBe("1 veya 3");
    expect(cardRange([1, 2, 4])).toBe("1, 2 veya 4");
    expect(cardRange([3])).toBe("3");
  });
});

/** The server side, bundled catalog (no store configured): what listings, the sitemap and the order endpoints see. */
describe("server catalog with packs", () => {
  const saved = process.env.WOO_URL;
  let catalog: typeof import("@/lib/catalog");
  let resolve: typeof import("@/lib/resolveLines");
  let orders: typeof import("@/lib/orders");
  let sitemap: typeof import("@/app/sitemap");
  beforeAll(async () => {
    process.env.WOO_URL = "";
    vi.resetModules();
    catalog = await import("@/lib/catalog");
    resolve = await import("@/lib/resolveLines");
    orders = await import("@/lib/orders");
    sitemap = await import("@/app/sitemap");
  });
  afterAll(() => {
    if (saved === undefined) delete process.env.WOO_URL;
    else process.env.WOO_URL = saved;
  });

  it("lists one card per model, never a pack on its own", async () => {
    const list = await catalog.getCatalog();
    expect(list).toHaveLength(products.length);
    expect(new Set(list.map((p) => p.slug)).size).toBe(products.length);
    expect(list.every((p) => (p.cards ?? 1) === 1)).toBe(true);
    const cr2032 = list.find((p) => p.slug === "cr2032")!;
    expect(cr2032.sku).toBe("MXC-CR2032-6");
    expect(cr2032.packInfo).toEqual({ options: 5, sellable: 5, inStock: true, fromPrice: 90 });
    // CR2450 has no packs on the store: one option to sell, four "Yakında".
    expect(list.find((p) => p.slug === "cr2450")!.packInfo).toMatchObject({ options: 5, sellable: 1 });
    // The special sizes have packs too; without a store none of them has a hand-set id, so only the single card sells.
    expect(list.find((p) => p.slug === "23a")!.packInfo).toMatchObject({ options: 5, sellable: 1, fromPrice: 90 });
    // A set is one option: no pack summary.
    expect(list.find((p) => p.slug === "karisik-cr2032-cr2025-cr2016")!.packInfo).toBeUndefined();
  });
  it("shows CR2016, CR1225 and the 27A + CR2430 set as Yakında even without a store, and lists them last", async () => {
    const list = await catalog.getCatalog();
    const cr2016 = list.find((p) => p.slug === "cr2016")!;
    expect(cr2016.packInfo).toMatchObject({ options: 5, sellable: 0, inStock: false });
    expect(modelListed(cr2016)).toBe(false);
    const set27 = list.find((p) => p.slug === "karisik-27a-cr2430")!;
    expect(set27).toMatchObject({ comingSoon: true, inStock: false });
    expect(modelListed(set27)).toBe(false);
    // CR1225's single card left the store and it never had a pack there: the whole model is "Yakında" until it is back.
    expect(list.find((p) => p.slug === "cr1225")!.packInfo).toMatchObject({ options: 5, sellable: 0, inStock: false });
    expect(list.slice(-3).map((p) => p.slug).sort()).toEqual(["cr1225", "cr2016", "karisik-27a-cr2430"]);
    // The CR set and the new models the store sells are on sale at the bundled prices.
    for (const slug of ["karisik-cr2032-cr2025-cr2016", "cr927", "ag5", "ag4", "ag3", "ag1"]) {
      expect(modelListed(list.find((p) => p.slug === slug)!), slug).toBe(true);
    }
  });
  it("gives the model page every option, ordered by cards, with the missing packs as Yakında", async () => {
    const model = await catalog.getCatalogModel("cr1220");
    expect(model!.face.sku).toBe("MXC-CR1220-6");
    expect(model!.options.map((o) => [o.cards, Boolean(o.comingSoon)])).toEqual([[1, false], [2, false], [3, false], [4, true], [5, true]]);
    expect((await catalog.getCatalogModel("4lr44"))!.options.map((o) => [o.cards, o.packSize, Boolean(o.comingSoon)])).toEqual([[1, 5, false], [2, 10, true], [3, 15, true], [4, 20, true], [5, 25, true]]);
    expect((await catalog.getCatalogModel("karisik-cr2032-cr2025-cr2016"))!.options).toHaveLength(1);
    expect(await catalog.getCatalogModel("cr2032-3k")).toBeUndefined();
  });
  it("keeps every pack SKU orderable through the SKU lookup", async () => {
    expect(await catalog.getSellableCatalog()).toHaveLength(allProducts.length);
    expect((await catalog.getCatalogBySkus(["MXC-CR2032-18", "MXC-AG13-60"])).map((p) => p.sku).sort()).toEqual(["MXC-AG13-60", "MXC-CR2032-18"]);
  });
  it("prices a pack line from the catalog, never from the client", async () => {
    const r = await resolve.resolveLines([{ sku: "MXC-CR2032-18", quantity: 2 }, { sku: "MXC-AG13-12", quantity: 1 }]);
    expect("lines" in r).toBe(true);
    if (!("lines" in r)) return;
    expect(r.lines.map((l) => [l.product.sku, l.product.price, l.product.name])).toEqual([
      ["MXC-CR2032-18", 190, "Maxycell CR2032 3V Lityum Pil · 3 kart (18 adet)"],
      ["MXC-AG13-12", 90, "Maxycell AG13 1.5V Alkalin Pil · 12'li"],
    ]);
    expect(orders.priceOrder(r.lines, "cod").subtotal).toBe(190 * 2 + 90);
  });
  it("refuses a pack the store does not sell (409), naming the pack", async () => {
    const r = await resolve.resolveLines([{ sku: "MXC-CR2450-30", quantity: 1 }]);
    expect("conflict" in r).toBe(true);
    if (!("conflict" in r)) return;
    expect(r.conflict.status).toBe(409);
    const body = await r.conflict.json();
    expect(body.unavailable).toEqual([{ sku: "MXC-CR2450-30", name: "CR2450 · 5 kart (30 adet)", reason: "not_sold" }]);
  });
  it("refuses CR2016 and the 27A + CR2430 set (409, not sold) like every other Yakında item", async () => {
    for (const [s, name] of [["MXC-CR2016-6", "CR2016 · 6'lı"], ["MXC-CR2016-18", "CR2016 · 3 kart (18 adet)"], ["MXC-SET-27A-CR2430", "27A + CR2430 · karışık set"]]) {
      const r = await resolve.resolveLines([{ sku: s, quantity: 1 }, { sku: "MXC-CR2032-6", quantity: 1 }]);
      expect("conflict" in r, s).toBe(true);
      if (!("conflict" in r)) continue;
      expect(r.conflict.status).toBe(409);
      expect((await r.conflict.json()).unavailable).toEqual([{ sku: s, name, reason: "not_sold" }]);
    }
    const ok = await resolve.resolveLines([{ sku: "MXC-SET-CR2032-CR2025-CR2016-6", quantity: 1 }]);
    expect("lines" in ok).toBe(true);
  });
  it("quotes a 31-line basket in full and refuses an oversized one (never trims it)", async () => {
    const { POST } = await import("@/app/api/quote/route");
    const { MAX_LINES } = await import("@/lib/validate");
    const post = (lines: { sku: string; quantity: number }[]) =>
      POST(new Request("http://localhost/api/quote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lines, payment: "cod" }) }));
    const buyable = (await catalog.getSellableCatalog()).filter((p) => p.inStock && !p.comingSoon);
    expect(buyable.length).toBeGreaterThan(30);
    const lines = buyable.slice(0, 31).map((p) => ({ sku: p.sku, quantity: 1 }));
    const ok = await post(lines);
    expect(ok.status).toBe(200);
    expect((await ok.json()).quote.subtotal).toBe(buyable.slice(0, 31).reduce((s, p) => s + p.price, 0));
    const tooMany = await post(Array.from({ length: MAX_LINES + 1 }, (_, i) => ({ sku: `MXC-X${i}`, quantity: 1 })));
    expect(tooMany.status).toBe(422);
    expect((await tooMany.json()).error).toMatch(String(MAX_LINES));
  });
  it("counts only what the store sells for marketing figures, the whole range for listings", async () => {
    const list = await catalog.getCatalog();
    expect(countModels(list)).toBe(25); // /urunler shows CR2016 too, as "Yakında"
    expect(countListedModels(list)).toBe(23); // "23 model, tek tedarikçi": CR2016 and CR1225 cannot be ordered
    expect(countListedSets(list)).toBe(1); // the 27A + CR2430 set is not on the store
  });
  it("puts one URL per model in the sitemap, no pack URLs", async () => {
    const urls = (await sitemap.default()).map((e) => e.url).filter((u) => u.includes("/urunler/"));
    // Every model and set on sale: all 27 but CR2016, CR1225 and the 27A + CR2430 set, which are "Yakında".
    expect(urls).toHaveLength(24);
    expect(new Set(urls).size).toBe(24);
    expect(urls.some((u) => /\/urunler\/(cr2016|cr1225|karisik-27a-cr2430)$/.test(u))).toBe(false);
    expect(urls.some((u) => u.endsWith("/urunler/karisik-cr2032-cr2025-cr2016"))).toBe(true);
    expect(urls.some((u) => /kart|-\dk$|\?/.test(u))).toBe(false);
  });
  it("reports models and packs separately in the health figures", async () => {
    const r = await catalog.getCatalogReport();
    expect(r.source).toBe("bundled");
    expect(r.total).toBe(27);
    expect(r.packs.total).toBe(100);
    // Bundled: the packs with a store id are on sale, the rest are "Yakında".
    expect(r.packs.inStock).toBe(Object.keys(WOO_ID_OVERRIDES).filter((s) => (sku(s).cards ?? 1) > 1).length);
    expect(r.packs.inStock).toBe(35);
    expect(r.packs.conflicts).toEqual([]);
    // Nothing can be said about the store without its answer.
    expect(r.packs.boundByStoreSku).toBe(0);
    expect(r.unmatchedStoreProducts).toEqual([]);
    expect(r.storeSkuIssues).toEqual([]);
  });
});
