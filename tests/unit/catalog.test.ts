import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import { allProducts, NOT_ON_STORE, products, getProduct, productsInCategory, WOO_ID_OVERRIDES } from "@/data/products";
import { categories } from "@/data/categories";
import { provinceCode, provinceName, provinces } from "@/data/provinces";
import { bindCatalog, bindingReport, matchRemote, mergeWooIntoCatalog, titlePackSize, type WooProduct } from "@/lib/woocommerce";
import { countModels, countSets } from "@/lib/packs";

describe("catalog data", () => {
  it("has 27 products (25 models and 2 mixed sets) with unique SKUs and slugs", () => {
    expect(products).toHaveLength(27);
    expect(countModels(products)).toBe(25);
    expect(countSets(products)).toBe(2);
    expect(new Set(products.map((p) => p.sku)).size).toBe(products.length);
    expect(new Set(products.map((p) => p.slug)).size).toBe(products.length);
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
    expect(productsInCategory("lityum-dugme")).toHaveLength(12); // 11 CR models + the CR2032/CR2025/CR2016 set
    expect(productsInCategory("alkalin-dugme")).toHaveLength(10);
    expect(productsInCategory("ozel-alkalin")).toHaveLength(5); // 4 special sizes + the 27A/CR2430 set
    expect(countModels(productsInCategory("lityum-dugme"))).toBe(11);
    expect(countModels(productsInCategory("ozel-alkalin"))).toBe(4);
  });
});

describe("models added on 27 Kasım 2026", () => {
  const NEW = ["cr1225", "cr2016", "cr927", "ag5", "ag4", "ag3", "ag1", "karisik-cr2032-cr2025-cr2016", "karisik-27a-cr2430"];
  it("are in the catalogue with their drawn stand-in photos flagged", () => {
    for (const slug of NEW) {
      const p = getProduct(slug);
      expect(p, slug).toBeDefined();
      expect(p!.representativeImage, slug).toBe(true);
    }
    // The models with real photos never carry the note.
    expect(getProduct("cr2032")!.representativeImage).toBeUndefined();
    expect(getProduct("ag13")!.representativeImage).toBeUndefined();
  });
  it("ship every image size the site asks for (front and back, lg / md / sm)", () => {
    for (const slug of NEW) {
      for (const side of ["front", "back"]) {
        for (const size of ["lg", "md", "sm"]) {
          expect(existsSync(path.join("public/products", slug, `${side}-${size}.webp`)), `${slug} ${side}-${size}`).toBe(true);
          expect(existsSync(path.join("public/products", slug, `${side}-cut-${size}.webp`)), `${slug} ${side}-cut-${size}`).toBe(true);
        }
      }
    }
  });
  it("gives the CR and AG models 1–5 cards and the two sets a single option", () => {
    for (const [slug, perCard] of [["cr1225", 6], ["cr2016", 6], ["cr927", 6], ["ag5", 12], ["ag4", 12], ["ag3", 12], ["ag1", 12]] as const) {
      const options = allProducts.filter((p) => p.slug === slug).sort((a, b) => a.cards! - b.cards!);
      expect(options.map((o) => o.packSize), slug).toEqual([1, 2, 3, 4, 5].map((n) => n * perCard));
    }
    for (const slug of ["karisik-cr2032-cr2025-cr2016", "karisik-27a-cr2430"]) {
      const options = allProducts.filter((p) => p.slug === slug);
      expect(options, slug).toHaveLength(1);
      expect(options[0].set).toBe(true);
      expect(options[0].group).toBeUndefined();
      expect(options[0].cards).toBeUndefined();
    }
    expect(getProduct("karisik-cr2032-cr2025-cr2016")!.sku).toBe("MXC-SET-CR2032-CR2025-CR2016-6");
    expect(getProduct("karisik-27a-cr2430")!.sku).toBe("MXC-SET-27A-CR2430");
  });
  it("marks only what the store does not have as known-absent, never a SKU with a store id", () => {
    // CR1225's single card left the store on 30 Kasım 2026 (product 8970 answers 404): no dead id is kept for it.
    expect([...NOT_ON_STORE].sort()).toEqual(["MXC-CR1225-6", "MXC-CR2016-6", "MXC-SET-27A-CR2430"]);
    for (const sku of NOT_ON_STORE) {
      expect(allProducts.some((p) => p.sku === sku), sku).toBe(true);
      expect(WOO_ID_OVERRIDES[sku], sku).toBeUndefined();
    }
    // CR2016 is not on the store in any pack, so none of its packs has an id either.
    expect(Object.keys(WOO_ID_OVERRIDES).filter((s) => s.startsWith("MXC-CR2016-"))).toEqual([]);
    expect(Object.values(WOO_ID_OVERRIDES)).not.toContain(8970);
  });
});

describe("mixed sets", () => {
  const crSet = getProduct("karisik-cr2032-cr2025-cr2016")!;
  const set27 = getProduct("karisik-27a-cr2430")!;
  it("list their contents model by model, never as equivalent codes", () => {
    for (const p of [crSet, set27]) {
      expect(p.equivalents, p.slug).toEqual([]);
      expect(p.contents?.length, p.slug).toBeGreaterThan(1);
      expect(p.highlights.join(" "), p.slug).not.toMatch(/blister/i); // nobody has seen these packs
    }
  });
  it("state the CR set's 2 + 2 + 2 split, as the store's own description does (product 9386)", () => {
    expect(crSet.contents!.map((c) => [c.model, c.count, c.capacityMah, c.heightMm])).toEqual([
      ["CR2032", 2, 220, 3.2], ["CR2025", 2, 165, 2.5], ["CR2016", 2, 90, 1.6],
    ]);
    expect(crSet.contents!.reduce((n, c) => n + c.count!, 0)).toBe(crSet.packSize);
    expect(crSet.description).toContain("2 × CR2032, 2 × CR2025 ve 2 × CR2016");
  });
  it("do not invent the 27A + CR2430 set's count or call it alkaline", () => {
    expect(set27.countUnknown).toBe(true);
    expect(set27.chemistry).toBe("Karışık");
    expect(set27.contents!.every((c) => c.count === undefined)).toBe(true);
    expect(set27.contents!.map((c) => [c.model, c.chemistry, c.diameterMm, c.heightMm])).toEqual([["27A", "Alkalin", 8, 28.2], ["CR2430", "Lityum", 24.5, 3]]);
  });
  it("take the count from the store title once the 27A + CR2430 set is bound by id", () => {
    const row: WooProduct = {
      id: 99001, name: "Maxycell 27A CR2430 Karışık Pil – 4 Adet", slug: "s", sku: "X", price: "120", regular_price: "120", sale_price: "", stock_status: "instock", images: [], categories: [],
    };
    const merged = mergeWooIntoCatalog([set27], [row], { [set27.sku]: row.id })[0];
    expect(merged).toMatchObject({ wooId: 99001, packSize: 4, price: 120 });
    expect(merged.countUnknown).toBeUndefined();
    // A title without a count leaves it unknown: still no invented figure.
    const silent = mergeWooIntoCatalog([set27], [{ ...row, name: "Maxycell 27A + CR2430 Karışık Set" }], { [set27.sku]: row.id })[0];
    expect(silent.countUnknown).toBe(true);
  });
});

/**
 * Every hand-set store id, with the title the store gave it on 27 Kasım 2026. A hand-set id binds whatever the title
 * says (lib/woocommerce.ts matchRemote), so the piece count is checked here instead: a new id must come with its title,
 * and a title that names a count must name the local pack size (a 6-piece set bound to a 4-piece product would sell
 * the wrong thing at the wrong per-piece price).
 */
describe("hand-set store ids against their store titles", () => {
  const TITLES: Record<number, string> = {
    8379: "Maxycell 12 x AG13 LR44 1.5 V Alkalin Düğme Pil",
    10502: "MaxyCell CR2032 Lityum Düğme Pil 3V 12&#8217;li (2 Kart) DL2032 ECR2032 BR2032",
    10504: "MaxyCell CR2032 Lityum Düğme Pil 3V 18&#8217;li (3 Kart) DL2032 ECR2032 BR2032",
    10506: "MaxyCell CR2032 Lityum Düğme Pil 3V 24&#8217;lü (4 Kart) DL2032 ECR2032 BR2032",
    10508: "MaxyCell CR2032 Lityum Düğme Pil 3V 30&#8217;lu (5 Kart) DL2032 ECR2032 BR2032",
    10510: "MaxyCell CR2025 Lityum Düğme Pil 3V 12&#8217;li (2 Kart) DL2025 ECR2025 BR2025",
    10512: "MaxyCell CR2025 Lityum Düğme Pil 3V 18&#8217;li (3 Kart) DL2025 ECR2025 BR2025",
    10514: "MaxyCell CR2025 Lityum Düğme Pil 3V 24&#8217;lü (4 Kart) DL2025 ECR2025 BR2025",
    10516: "MaxyCell CR2025 Lityum Düğme Pil 3V 30&#8217;lu (5 Kart) DL2025 ECR2025 BR2025",
    10522: "MaxyCell CR2430 Lityum Düğme Pil 3V 12&#8217;li (2 Kart) DL2430 ECR2430 BR2430",
    10524: "MaxyCell CR2430 Lityum Düğme Pil 3V 18&#8217;li (3 Kart) DL2430 ECR2430 BR2430",
    10526: "MaxyCell CR2430 Lityum Düğme Pil 3V 24&#8217;lü (4 Kart) DL2430 ECR2430 BR2430",
    10528: "MaxyCell CR2430 Lityum Düğme Pil 3V 30&#8217;lu (5 Kart) DL2430 ECR2430 BR2430",
    10518: "MaxyCell CR1220 Lityum Düğme Pil 3V 12&#8217;li (2 Kart) DL1220 ECR1220 BR1220",
    10520: "MaxyCell CR1220 Lityum Düğme Pil 3V 18&#8217;li (3 Kart) DL1220 ECR1220 BR1220",
    8447: "Maxycell 12 adet 1632 CR1632 DL1632 3V Lityum Madeni Para Pilleri",
    8278: "Maxycell 24 Adet AG13 LR44 Alkalin Düğme Pil 1.5V Uzun Ömürlü Güvenilir CR44 SR44 303 357 675",
    10530: "MaxyCell AG13 LR44 Alkalin Düğme Pil 1.5V 36&#8217;lı (3 Kart) A76 L1154 357A",
    8398: "Maxycell AG13 LR44 1.5V Alkalin Düğme Pil – 48 Adet",
    10498: "Maxycell AG13 LR44 1.5V Alkalin Düğme Pil – 60 Adet",
    10560: "MaxyCell AG10 LR1130 Alkalin Düğme Pil 1.5V 24&#8217;lü (2 Kart) LR54 389 390 189 SR1130",
    10562: "MaxyCell AG10 LR1130 Alkalin Düğme Pil 1.5V 36&#8217;lı (3 Kart) LR54 389 390 189 SR1130",
    10556: "MaxyCell AG7 LR927 Alkalin Düğme Pil 1.5V 24&#8217;lü (2 Kart) LR57 395 399 SR927",
    10558: "MaxyCell AG7 LR927 Alkalin Düğme Pil 1.5V 36&#8217;lı (3 Kart) LR57 395 399 SR927",
    10552: "MaxyCell AG6 LR920 Alkalin Düğme Pil 1.5V 24&#8217;lü (2 Kart) LR69 371 SR920",
    10554: "MaxyCell AG6 LR920 Alkalin Düğme Pil 1.5V 36&#8217;lı (3 Kart) LR69 371 SR920",
    8329: "Maxycell CR927 3V Lityum Düğme Pil – 6 Adet",
    9187: "Maxycell LR754 AG5 1.5V Alkalin Düğme Pil – 12 Adet",
    10548: "MaxyCell AG5 LR754 Alkalin Düğme Pil 1.5V 24&#8217;lü (2 Kart) LR48 393 SR754",
    10550: "MaxyCell AG5 LR754 Alkalin Düğme Pil 1.5V 36&#8217;lı (3 Kart) LR48 393 SR754",
    8949: "Maxycell 377 AG4 1.5V Alkalin Düğme Pil – 12 Adet",
    10542: "MaxyCell AG4 LR626 Alkalin Düğme Pil 1.5V 36&#8217;lı (3 Kart) LR66 377 SR626",
    10544: "MaxyCell AG4 LR626 Alkalin Düğme Pil 1.5V 48&#8217;li (4 Kart) LR66 377 SR626",
    10546: "MaxyCell AG4 LR626 Alkalin Düğme Pil 1.5V 60&#8217;lı (5 Kart) LR66 377 SR626",
    8956: "Maxycell LR41 AG3 1.5V Alkalin Düğme Pil – 12 Adet",
    8419: "Maxycell LR41 AG3 1.5V Alkalin Düğme Pil – 24 Adet",
    10536: "MaxyCell AG3 LR41 Alkalin Düğme Pil 1.5V 36&#8217;lı (3 Kart) 392 SR41 LR736",
    10538: "MaxyCell AG3 LR41 Alkalin Düğme Pil 1.5V 48&#8217;li (4 Kart) 392 SR41 LR736",
    10540: "MaxyCell AG3 LR41 Alkalin Düğme Pil 1.5V 60&#8217;lı (5 Kart) 392 SR41 LR736",
    9150: "Maxycell LR621 AG1 1.5V Alkalin Düğme Pil – 12 Adet",
    10532: "MaxyCell AG1 LR621 Alkalin Düğme Pil 1.5V 36&#8217;lı (3 Kart) LR60 364 SR621",
    9386: "Maxycell CR2032 CR2025 CR2016 Karışık 3V Lityum Düğme Pil – 6 Adet",
  };
  it("has a recorded title for every hand-set id", () => {
    const missing = Object.entries(WOO_ID_OVERRIDES).filter(([, id]) => !TITLES[id]).map(([sku]) => sku);
    expect(missing, "add the store title of each new id to TITLES").toEqual([]);
  });
  it("binds every SKU only to a store title that names its own piece count (or none)", () => {
    for (const [sku, id] of Object.entries(WOO_ID_OVERRIDES)) {
      const local = allProducts.find((p) => p.sku === sku)!;
      const named = titlePackSize(TITLES[id]);
      expect(local.countUnknown, sku).toBeFalsy(); // an unconfirmed count takes the title's (see mixed sets)
      if (named !== undefined) expect(named, `${sku} → ${id}`).toBe(local.packSize);
    }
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
  /** Pack titles of the models added on 27 Kasım 2026, as the Store API returned them that day (HTML-encoded). */
  const newPacks: WooProduct[] = [
    row(10532, "MaxyCell AG1 LR621 Alkalin Düğme Pil 1.5V 36&#8217;lı (3 Kart) LR60 364 SR621"),
    row(10536, "MaxyCell AG3 LR41 Alkalin Düğme Pil 1.5V 36&#8217;lı (3 Kart) 392 SR41 LR736"),
    row(10538, "MaxyCell AG3 LR41 Alkalin Düğme Pil 1.5V 48&#8217;li (4 Kart) 392 SR41 LR736"),
    row(10540, "MaxyCell AG3 LR41 Alkalin Düğme Pil 1.5V 60&#8217;lı (5 Kart) 392 SR41 LR736"),
    row(10542, "MaxyCell AG4 LR626 Alkalin Düğme Pil 1.5V 36&#8217;lı (3 Kart) LR66 377 SR626"),
    row(10544, "MaxyCell AG4 LR626 Alkalin Düğme Pil 1.5V 48&#8217;li (4 Kart) LR66 377 SR626"),
    row(10546, "MaxyCell AG4 LR626 Alkalin Düğme Pil 1.5V 60&#8217;lı (5 Kart) LR66 377 SR626"),
    row(10548, "MaxyCell AG5 LR754 Alkalin Düğme Pil 1.5V 24&#8217;lü (2 Kart) LR48 393 SR754"),
    row(10550, "MaxyCell AG5 LR754 Alkalin Düğme Pil 1.5V 36&#8217;lı (3 Kart) LR48 393 SR754"),
  ];
  const withPacks = [...store, ...newPacks];
  const sku = (s: string) => allProducts.find((p) => p.sku === s)!;

  it("has the 18 titles the fixture claims, and the 9 pack titles of the new models", () => {
    expect(store).toHaveLength(18);
    expect(newPacks).toHaveLength(9);
  });
  it("binds by title exactly these fifteen models; CR1220 stays out because the store sells 5 pieces", () => {
    const { boundSkus } = bindingReport(products, withPacks);
    expect([...boundSkus].sort()).toEqual([
      "MXC-23A-5", "MXC-4LR44-5", "MXC-AG1-12", "MXC-AG3-12", "MXC-AG4-12", "MXC-AG5-12", "MXC-AG6-12",
      "MXC-CR1225-6", "MXC-CR1616-6", "MXC-CR1620-6", "MXC-CR2025-6", "MXC-CR2032-6", "MXC-CR2450-6", "MXC-CR927-6", "MXC-LR1-5",
    ]);
  });
  it("binds the new single cards to their own 1-card store products", () => {
    const merged = mergeWooIntoCatalog(products, withPacks);
    const id = (s: string) => merged.find((p) => p.sku === s)!.wooId;
    expect(id("MXC-CR927-6")).toBe(8329);
    expect(id("MXC-CR1225-6")).toBe(8970);
    expect(id("MXC-AG5-12")).toBe(9187);
    expect(id("MXC-AG4-12")).toBe(8949); // "Maxycell 377 AG4 …": the model code is a whole token of the title
    expect(id("MXC-AG3-12")).toBe(8956);
    expect(id("MXC-AG1-12")).toBe(9150);
  });
  it("leaves the other twelve unbound, CR2016 and both sets among them", () => {
    const { unboundSkus } = bindingReport(products, withPacks);
    expect([...unboundSkus].sort()).toEqual([
      "MXC-27A-5", "MXC-AG10-12", "MXC-AG12-12", "MXC-AG13-12", "MXC-AG7-12", "MXC-AG9-12", "MXC-CR1220-6", "MXC-CR1632-6", "MXC-CR2016-6", "MXC-CR2430-6",
      "MXC-SET-27A-CR2430", "MXC-SET-CR2032-CR2025-CR2016-6",
    ]);
  });
  it("lists the store products no title claims: the 24-piece AG3, the mixed set, the 5-piece CR1220 and every pack", () => {
    const ids = bindingReport(products, withPacks).unmatchedStore.map((r) => r.id).sort((a, b) => a - b);
    expect(ids).toEqual([8419, 8430, 9386, ...newPacks.map((r) => r.id)]);
  });
  it("binds the new packs and the CR2032 + CR2025 + CR2016 set only through their hand-set ids", () => {
    const { bound, conflicts } = bindCatalog(allProducts, withPacks, WOO_ID_OVERRIDES);
    const id = (s: string) => bound.get(s)?.id;
    expect(conflicts).toEqual([]);
    expect(id("MXC-SET-CR2032-CR2025-CR2016-6")).toBe(9386);
    // The mixed title names three models but sells none of them on its own; without the hand-set id nothing takes it.
    expect(matchRemote(sku("MXC-SET-CR2032-CR2025-CR2016-6"), withPacks)).toBeUndefined();
    expect(matchRemote(sku("MXC-CR2016-6"), withPacks)).toBeUndefined();
    expect(matchRemote(sku("MXC-CR2032-6"), withPacks)?.id).toBe(9567);
    expect(id("MXC-AG1-36")).toBe(10532);
    expect(id("MXC-AG3-24")).toBe(8419);
    expect([36, 48, 60].map((n) => id(`MXC-AG3-${n}`))).toEqual([10536, 10538, 10540]);
    expect([36, 48, 60].map((n) => id(`MXC-AG4-${n}`))).toEqual([10542, 10544, 10546]);
    expect([24, 36].map((n) => id(`MXC-AG5-${n}`))).toEqual([10548, 10550]);
    for (const s of ["MXC-AG1-36", "MXC-AG5-24", "MXC-AG4-48"]) expect(matchRemote(sku(s), withPacks), s).toBeUndefined();
  });
  it("leaves CR2016 (every pack) and the 27A + CR2430 set unbound: they are not on the store", () => {
    const { bound } = bindCatalog(allProducts, withPacks, WOO_ID_OVERRIDES);
    for (const p of allProducts.filter((x) => x.slug === "cr2016" || x.slug === "karisik-27a-cr2430")) expect(bound.has(p.sku), p.sku).toBe(false);
  });
  it("never binds the AG3 single card (12 pieces) to the 24-piece store product", () => {
    const { bound } = bindCatalog(allProducts, withPacks, WOO_ID_OVERRIDES);
    expect(bound.get("MXC-AG3-12")?.id).toBe(8956);
    // The 12-piece product gone from the store: the single card stays unbound, by title and with the whole table.
    const without = withPacks.filter((r) => r.id !== 8956);
    expect(matchRemote(sku("MXC-AG3-12"), without)).toBeUndefined();
    const rebound = bindCatalog(allProducts, without, WOO_ID_OVERRIDES).bound;
    expect(rebound.has("MXC-AG3-12")).toBe(false);
    expect(rebound.get("MXC-AG3-24")?.id).toBe(8419);
    expect(bindCatalog(products, without).bound.has("MXC-AG3-12")).toBe(false);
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
