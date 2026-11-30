import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { allProducts, NOT_ON_STORE, packProducts, PACK_SEED_PRICES, WOO_ID_OVERRIDES } from "@/data/products";
import { bindCatalog, bindingReport, matchRemote, mergeWooIntoCatalog, siteSkuOfStoreSku, storeSkuContradiction, type WooProduct } from "@/lib/woocommerce";

const sku = (s: string) => allProducts.find((p) => p.sku === s)!;
const row = (id: number, storeSku: string, name: string, price = 140, stock: WooProduct["stock_status"] = "instock"): WooProduct => ({
  id, name, slug: `s${id}`, sku: storeSku, price: String(price), regular_price: String(price), sale_price: "", stock_status: stock, images: [], categories: [],
});

describe("the store's KD-MAXY SKU scheme", () => {
  it("names the site SKU: KD-MAXY-<MODEL>-<PIECES> is MXC-<MODEL>-<PIECES>, in any letter case", () => {
    expect(siteSkuOfStoreSku("KD-MAXY-CR2450-12")).toBe("MXC-CR2450-12");
    expect(siteSkuOfStoreSku("KD-MAXY-23A-10")).toBe("MXC-23A-10");
    expect(siteSkuOfStoreSku("KD-MAXY-4LR44-25")).toBe("MXC-4LR44-25");
    expect(siteSkuOfStoreSku("kd-maxy-cr2450-12")).toBe("MXC-CR2450-12");
    expect(siteSkuOfStoreSku(" Kd-Maxy-Ag13-36 ")).toBe("MXC-AG13-36");
  });
  it("is exact: other SKUs, a missing piece count or extra text name nothing", () => {
    for (const other of ["", "B0FDP2XJLC", "MAXYCR2032", "00229-3", "5060435281394-1", "KD-MAXY-CR2450", "KD-MAXY-12", "KD-MAXY--12", "KD-MAXYCR2450-12", "XKD-MAXY-CR2450-12", "KD-MAXY-CR2450-12-B", "KD-MAXY-CR2450-12 kopya", "KD-OTHER-CR2450-12"]) {
      expect(siteSkuOfStoreSku(other), other).toBeUndefined();
    }
    expect(siteSkuOfStoreSku(undefined)).toBeUndefined();
  });
});

describe("binding a pack by its store SKU", () => {
  const pack = row(20001, "KD-MAXY-CR2450-12", "MaxyCell CR2450 Lityum Düğme Pil 3V 12&#8217;li (2 Kart) DL2450 ECR2450 BR2450", 140);

  it("binds a pack that has no hand-set id, with the store's price and stock", () => {
    expect(WOO_ID_OVERRIDES["MXC-CR2450-12"]).toBeUndefined();
    expect(matchRemote(sku("MXC-CR2450-12"), [pack])?.id).toBe(20001);
    const { bound, via, skuIssues } = bindCatalog(allProducts, [pack], WOO_ID_OVERRIDES);
    expect([...bound.keys()]).toEqual(["MXC-CR2450-12"]);
    expect(via.get("MXC-CR2450-12")).toBe("storeSku");
    expect(skuIssues).toEqual([]);
    const merged = mergeWooIntoCatalog(allProducts, [{ ...pack, price: "155", regular_price: "155", stock_status: "outofstock" }], WOO_ID_OVERRIDES);
    expect(merged.find((p) => p.sku === "MXC-CR2450-12")).toMatchObject({ wooId: 20001, price: 155, inStock: false, cards: 2, packSize: 12 });
  });
  it("is case-insensitive and exact", () => {
    for (const s of ["kd-maxy-cr2450-12", "Kd-Maxy-Cr2450-12", "KD-MAXY-cr2450-12"]) {
      expect(bindCatalog(allProducts, [{ ...pack, sku: s }]).bound.get("MXC-CR2450-12")?.id, s).toBe(20001);
    }
    for (const s of ["KD-MAXY-CR2450-12-X", "KD-MAXY-CR2450", "KD-MAXY-CR245-12", "XKD-MAXY-CR2450-12"]) {
      expect(bindCatalog(allProducts, [{ ...pack, sku: s }]).bound.size, s).toBe(0);
    }
  });
  it("binds a pack whose title states no count at all: the SKU is the statement", () => {
    const silent = { ...pack, name: "MaxyCell CR2450 Lityum Düğme Pil" };
    expect(storeSkuContradiction(sku("MXC-CR2450-12"), silent)).toBeUndefined();
    expect(bindCatalog(allProducts, [silent]).bound.get("MXC-CR2450-12")?.id).toBe(20001);
    // Without a KD-MAXY SKU the same title binds the single card (by title) and never the pack.
    const titled = { ...silent, name: "Maxycell CR2450 Lityum Düğme Pil", sku: "B0X" };
    expect([...bindCatalog(allProducts, [titled]).bound.keys()]).toEqual(["MXC-CR2450-6"]);
  });
  it("a hand-set id wins over the store SKU, and the loser is reported", () => {
    const byHand = row(20002, "B0HANDSET", "MaxyCell CR2450 Lityum Düğme Pil 3V 12&#8217;li (2 Kart)", 150);
    const { bound, via, skuIssues } = bindCatalog(allProducts, [pack, byHand], { "MXC-CR2450-12": 20002 });
    expect(bound.get("MXC-CR2450-12")?.id).toBe(20002);
    expect(via.get("MXC-CR2450-12")).toBe("override");
    expect(skuIssues).toEqual([{ id: 20001, storeSku: "KD-MAXY-CR2450-12", name: "MaxyCell CR2450 Lityum Düğme Pil 3V 12’li (2 Kart) DL2450 ECR2450 BR2450", sku: "MXC-CR2450-12", reason: "override", boundTo: 20002 }]);
    expect(matchRemote(sku("MXC-CR2450-12"), [pack, byHand], { "MXC-CR2450-12": 20002 })?.id).toBe(20002);
    // The loser is not handed to anything else, and shows among the store products nobody sells.
    expect([...bound.values()].map((r) => r.id)).toEqual([20002]);
    expect(bindingReport(allProducts, [pack, byHand], { "MXC-CR2450-12": 20002 }).unmatchedStore.map((r) => r.id)).toEqual([20001]);
  });
  it("a hand-set id that names the very product its SKU names is no issue", () => {
    const { bound, via, skuIssues } = bindCatalog(allProducts, [pack], { "MXC-CR2450-12": 20001 });
    expect(bound.get("MXC-CR2450-12")?.id).toBe(20001);
    expect(via.get("MXC-CR2450-12")).toBe("override");
    expect(skuIssues).toEqual([]);
  });
  it("falls back to the store SKU when the hand-set id is gone from the store", () => {
    const { bound, via } = bindCatalog(allProducts, [pack], { "MXC-CR2450-12": 99999 });
    expect(bound.get("MXC-CR2450-12")?.id).toBe(20001);
    expect(via.get("MXC-CR2450-12")).toBe("storeSku");
  });
  it("refuses a product whose title states another piece count than its SKU, and reports it", () => {
    const wrong = row(20003, "KD-MAXY-CR2450-12", "MaxyCell CR2450 Lityum Düğme Pil 3V 18&#8217;li (3 Kart) DL2450");
    expect(storeSkuContradiction(sku("MXC-CR2450-12"), wrong)).toMatchObject({ skuPieces: 12, titlePieces: 18 });
    expect(matchRemote(sku("MXC-CR2450-12"), [wrong])).toBeUndefined();
    const { bound, skuIssues } = bindCatalog(allProducts, [wrong], WOO_ID_OVERRIDES);
    // Not the 12-pack its SKU names, not the 18-pack its title names, not the single card: nothing is guessed.
    expect(bound.size).toBe(0);
    expect(skuIssues).toEqual([{ id: 20003, storeSku: "KD-MAXY-CR2450-12", name: "MaxyCell CR2450 Lityum Düğme Pil 3V 18’li (3 Kart) DL2450", sku: "MXC-CR2450-12", reason: "title_contradicts", titlePieces: 18 }]);
    const report = bindingReport(allProducts, [wrong], WOO_ID_OVERRIDES);
    expect(report.skuIssues).toHaveLength(1);
    expect(report.unmatchedStore).toEqual([{ id: 20003, sku: "KD-MAXY-CR2450-12", name: "MaxyCell CR2450 Lityum Düğme Pil 3V 18’li (3 Kart) DL2450", inStock: true }]);
    expect(mergeWooIntoCatalog(allProducts, [wrong], WOO_ID_OVERRIDES).some((p) => p.wooId)).toBe(false);
  });
  it("refuses a title in every way the store writes a count, and a wrong card count", () => {
    for (const name of ["Maxycell CR2450 3V Lityum Düğme Pil – 6 Adet", "Maxycell 24 Adet CR2450", "Maxycell 18 x CR2450 3V", "MaxyCell CR2450 12’li (3 Kart)"]) {
      expect(bindCatalog(allProducts, [{ ...pack, name }]).bound.size, name).toBe(0);
    }
    expect(storeSkuContradiction(sku("MXC-CR2450-12"), { ...pack, name: "MaxyCell CR2450 12’li (3 Kart)" })).toMatchObject({ titleCards: 3 });
  });
  it("a contradicted product still leaves a correct one free to bind", () => {
    const wrong = row(20003, "KD-MAXY-CR2450-12", "MaxyCell CR2450 Lityum Düğme Pil 3V 18&#8217;li (3 Kart)");
    const { bound, skuIssues } = bindCatalog(allProducts, [wrong, { ...pack, id: 20009 }]);
    expect(bound.get("MXC-CR2450-12")?.id).toBe(20009);
    expect(skuIssues.map((i) => [i.id, i.reason])).toEqual([[20003, "title_contradicts"]]);
  });
  it("two store products that name one site SKU: the lowest id is bound whatever the order, the other is reported", () => {
    const twin = { ...pack, id: 20010, sku: "kd-maxy-cr2450-12" };
    for (const store of [[pack, twin], [twin, pack]]) {
      const { bound, skuIssues } = bindCatalog(allProducts, store);
      expect(bound.get("MXC-CR2450-12")?.id).toBe(20001);
      expect([...bound.values()].map((r) => r.id)).toEqual([20001]);
      expect(skuIssues).toEqual([{ id: 20010, storeSku: "kd-maxy-cr2450-12", name: "MaxyCell CR2450 Lityum Düğme Pil 3V 12’li (2 Kart) DL2450 ECR2450 BR2450", sku: "MXC-CR2450-12", reason: "duplicate", boundTo: 20001 }]);
      expect(matchRemote(sku("MXC-CR2450-12"), store)?.id).toBe(20001);
    }
    // With a hand-set id for one of them the table decides, not the id order.
    const forced = bindCatalog(allProducts, [pack, twin], { "MXC-CR2450-12": 20010 });
    expect(forced.bound.get("MXC-CR2450-12")?.id).toBe(20010);
    expect(forced.skuIssues.map((i) => [i.id, i.reason, i.boundTo])).toEqual([[20001, "override", 20010]]);
  });
  it("never binds one store product to two site SKUs", () => {
    // A hand-set id hands the 12-pack's product to the 18-pack by mistake: the 12-pack must not sell it as well.
    const { bound } = bindCatalog(allProducts, [pack], { "MXC-CR2450-18": 20001 });
    expect([...bound.keys()]).toEqual(["MXC-CR2450-18"]);
    const ids = [...bindCatalog(allProducts, [pack, { ...pack, id: 20010 }, row(20011, "KD-MAXY-CR2450-18", "MaxyCell CR2450 18’li (3 Kart)")]).bound.values()].map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("a SKU whose hand-set id was taken by another SKU does not fall back to the store SKU", () => {
    const other = row(20020, "B0OTHER", "MaxyCell CR2450 Lityum Düğme Pil 3V 18&#8217;li (3 Kart)");
    // The same id written for the single card and the 2-card pack: the first in catalog order keeps it.
    const { bound, conflicts, skuIssues } = bindCatalog(allProducts, [pack, other], { "MXC-CR2450-6": 20020, "MXC-CR2450-12": 20020 });
    expect(conflicts).toEqual([{ sku: "MXC-CR2450-12", id: 20020, boundTo: "MXC-CR2450-6" }]);
    expect(bound.has("MXC-CR2450-12")).toBe(false);
    expect(skuIssues.map((i) => [i.id, i.reason])).toEqual([[20001, "override"]]);
  });
  it("never uses the title of a product that carries a KD-MAXY SKU", () => {
    // A model the site does not list, with a title that would bind the CR2032 single card.
    const stray = row(20030, "KD-MAXY-CR9999-6", "Maxycell CR2032 3V Lityum Düğme Pil – 6 Adet");
    expect(bindCatalog(allProducts, [stray]).bound.size).toBe(0);
    expect(matchRemote(sku("MXC-CR2032-6"), [stray])).toBeUndefined();
    expect(bindingReport(allProducts, [stray]).unmatchedStore).toEqual([{ id: 20030, sku: "KD-MAXY-CR9999-6", name: stray.name, inStock: true }]);
    // And a pack title never binds a pack without the SKU or an id.
    expect(bindCatalog(allProducts, [{ ...pack, sku: "B0NOSKU" }]).bound.size).toBe(0);
  });
  it("binds a single card by the scheme too (pieces = one card)", () => {
    const single = row(20040, "KD-MAXY-CR1225-6", "MaxyCell CR1225 Lityum Düğme Pil 3V 6&#8217;lı DL1225");
    const { bound, via } = bindCatalog(allProducts, [single], WOO_ID_OVERRIDES);
    expect(bound.get("MXC-CR1225-6")?.id).toBe(20040);
    expect(via.get("MXC-CR1225-6")).toBe("storeSku");
    const special = row(20041, "KD-MAXY-23A-5", "MaxyCell 23A Alkalin Pil 12V 5&#8217;li");
    expect(bindCatalog(allProducts, [special]).bound.get("MXC-23A-5")?.id).toBe(20041);
    // A single-card SKU on a multi-card title is a contradiction like any other.
    expect(bindCatalog(allProducts, [{ ...single, name: "MaxyCell CR1225 Lityum Düğme Pil 3V 12&#8217;li (2 Kart)" }]).bound.size).toBe(0);
  });
});

describe("CR1225 after its store product was removed", () => {
  it("keeps no hand-set id for it and treats it as not on the store", () => {
    expect(WOO_ID_OVERRIDES["MXC-CR1225-6"]).toBeUndefined();
    expect(NOT_ON_STORE.has("MXC-CR1225-6")).toBe(true);
  });
  it("binds again by title when the store re-adds it under a new id", () => {
    const back = row(30001, "B0NEWCR1225", "Maxycell CR1225 3V Lityum Düğme Pil – 6 Adet", 90);
    const { bound, via } = bindCatalog(allProducts, [back], WOO_ID_OVERRIDES);
    expect(bound.get("MXC-CR1225-6")?.id).toBe(30001);
    expect(via.get("MXC-CR1225-6")).toBe("title");
  });
});

/**
 * The whole Maxycell range as teknokalite.com's Store API returned it on 30 Kasım 2026 (116 products, both pages of
 * /wp-json/wc/store/v1/products?search=maxycell), reduced to [id, sku, title, price in TL, in stock].
 */
describe("the live store of 30 Kasım 2026 (116 products)", () => {
  const rows = JSON.parse(readFileSync(path.join("tests/unit/fixtures/store-2026-11-30.json"), "utf8")) as [number, string, string, number, boolean][];
  const store = rows.map(([id, storeSku, name, price, inStock]) => row(id, storeSku, name, price, inStock ? "instock" : "outofstock"));
  const { bound, conflicts, skuIssues, via } = bindCatalog(allProducts, store, WOO_ID_OVERRIDES);
  const merged = mergeWooIntoCatalog(allProducts, store, WOO_ID_OVERRIDES);
  const kd = store.filter((r) => /^KD-MAXY-/i.test(r.sku));

  it("is the full answer: 116 products with unique ids, 87 of them under the KD-MAXY scheme", () => {
    expect(store).toHaveLength(116);
    expect(new Set(store.map((r) => r.id)).size).toBe(116);
    expect(kd).toHaveLength(87);
  });
  it("binds every KD-MAXY product to the MXC SKU its SKU names, with the right piece count", () => {
    const byId = new Map([...bound].map(([s, r]) => [r.id, s]));
    for (const r of kd) {
      const m = /^KD-MAXY-(.+)-(\d+)$/.exec(r.sku)!;
      const expected = `MXC-${m[1]}-${m[2]}`;
      expect(byId.get(r.id), `${r.id} ${r.sku}`).toBe(expected);
      const local = sku(expected);
      expect(local.packSize, expected).toBe(Number(m[2]));
      expect(local.model, expected).toBe(m[1]);
      expect(local.packSize, expected).toBe(local.piecesPerCard! * local.cards!);
      expect(local.cards, expected).toBeGreaterThan(1); // the store uses the scheme for multi-card packs only, so far
    }
  });
  it("binds nothing twice and reports no conflict, contradiction or duplicate", () => {
    const ids = [...bound.values()].map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(conflicts).toEqual([]);
    expect(skuIssues).toEqual([]);
    const wooIds = merged.filter((p) => p.wooId).map((p) => p.wooId);
    expect(new Set(wooIds).size).toBe(wooIds.length);
  });
  it("claims all 116 store products: none is left unbound", () => {
    expect(bound.size).toBe(116);
    expect(bindingReport(allProducts, store, WOO_ID_OVERRIDES).unmatchedStore).toEqual([]);
  });
  it("binds the 57 packs added after 27 Kasım through their store SKU, the older ones still through their hand-set ids", () => {
    const how = (v: string) => [...via].filter(([, x]) => x === v).map(([s]) => s);
    expect(how("storeSku")).toHaveLength(57);
    expect(how("storeSku").every((s) => (sku(s).cards ?? 1) > 1 && !WOO_ID_OVERRIDES[s])).toBe(true);
    expect(how("override")).toHaveLength(Object.keys(WOO_ID_OVERRIDES).length);
    for (const [s, id] of Object.entries(WOO_ID_OVERRIDES)) expect(bound.get(s)?.id, s).toBe(id);
    expect(how("sku")).toEqual([]);
    // Single cards whose titles bind them: the 4 special sizes and the CR / AG cards without a hand-set id.
    expect(how("title").sort()).toEqual([
      "MXC-23A-5", "MXC-27A-5", "MXC-4LR44-5", "MXC-AG10-12", "MXC-AG12-12", "MXC-AG6-12", "MXC-AG7-12", "MXC-AG9-12",
      "MXC-CR1220-6", "MXC-CR1616-6", "MXC-CR1620-6", "MXC-CR1632-6", "MXC-CR2025-6", "MXC-CR2032-6", "MXC-CR2430-6", "MXC-CR2450-6", "MXC-LR1-5",
    ]);
  });
  it("opens the packs that were Yakında: CR2450, CR1616, CR1620, CR927, AG9, AG12 and the 5-per-card models", () => {
    const id = (s: string) => bound.get(s)?.id;
    expect([12, 18, 24, 30].map((n) => id(`MXC-CR2450-${n}`))).toEqual([10617, 10621, 10625, 10628]);
    expect([10, 15, 20, 25].map((n) => id(`MXC-23A-${n}`))).toEqual([10692, 10695, 10698, 10701]);
    expect([10, 15, 20, 25].map((n) => id(`MXC-27A-${n}`))).toEqual([10704, 10707, 10710, 10713]);
    expect([10, 15, 20, 25].map((n) => id(`MXC-LR1-${n}`))).toEqual([10716, 10719, 10722, 10725]);
    expect([10, 15, 20, 25].map((n) => id(`MXC-4LR44-${n}`))).toEqual([10728, 10731, 10734, 10737]);
    expect(id("MXC-CR1632-12")).toBe(8447); // hand-set: its title and SKU are the old kind
    expect([18, 24, 30].map((n) => id(`MXC-CR1632-${n}`))).toEqual([10740, 10742, 10744]);
    expect(id("MXC-AG3-24")).toBe(8419);
  });
  it("leaves only what the store really lacks unbound: CR2016 and CR1225 in every pack, and the 27A + CR2430 set", () => {
    const unbound = allProducts.filter((p) => !bound.has(p.sku)).map((p) => p.sku).sort();
    expect(unbound).toEqual([
      "MXC-CR1225-12", "MXC-CR1225-18", "MXC-CR1225-24", "MXC-CR1225-30", "MXC-CR1225-6",
      "MXC-CR2016-12", "MXC-CR2016-18", "MXC-CR2016-24", "MXC-CR2016-30", "MXC-CR2016-6",
      "MXC-SET-27A-CR2430",
    ]);
    // Every single option the bundled catalog calls absent is absent here too.
    for (const s of NOT_ON_STORE) expect(bound.has(s), s).toBe(false);
    expect(packProducts.filter((p) => bound.has(p.sku))).toHaveLength(92);
  });
  it("sells every bound pack at the store's price, which matches the seed prices of the 5-per-card packs", () => {
    const price = (s: string) => merged.find((p) => p.sku === s)!.price;
    for (const [model, prices] of Object.entries(PACK_SEED_PRICES)) {
      for (const [cards, seed] of Object.entries(prices)) {
        const s = `MXC-${model}-${Number(cards) * 5}`;
        expect(price(s), s).toBe(seed);
        expect(sku(s).price, s).toBe(seed);
      }
    }
    expect(price("MXC-CR2450-30")).toBe(290);
    // Single cards follow the store, not the bundled figure.
    expect(price("MXC-23A-5")).toBe(85);
    expect(price("MXC-LR1-5")).toBe(100);
    expect(price("MXC-4LR44-5")).toBe(130);
  });
  it("follows the store when a bound pack's price or stock changes", () => {
    const changed = store.map((r) => (r.id === 10692 ? { ...r, price: "199", regular_price: "199", stock_status: "outofstock" as const } : r));
    const pack = mergeWooIntoCatalog(allProducts, changed, WOO_ID_OVERRIDES).find((p) => p.sku === "MXC-23A-10")!;
    expect(pack).toMatchObject({ wooId: 10692, price: 199, inStock: false });
  });
});

/** The server catalog against a fake Store API that answers with the 30 Kasım snapshot, as the live site reads it. */
describe("server catalog bound to the store (public Store API)", () => {
  const rows = JSON.parse(readFileSync(path.join("tests/unit/fixtures/store-2026-11-30.json"), "utf8")) as [number, string, string, number, boolean][];
  type Row = (typeof rows)[number];
  const storeProduct = ([id, storeSku, name, price, inStock]: Row) => ({
    id, name, slug: `s${id}`, sku: storeSku, is_in_stock: inStock, images: [], categories: [],
    prices: { price: String(price * 100), regular_price: String(price * 100), sale_price: String(price * 100), currency_minor_unit: 2 },
  });
  const saved = { url: process.env.WOO_URL, key: process.env.WOO_CONSUMER_KEY, secret: process.env.WOO_CONSUMER_SECRET };
  let answer: Row[] | "down" = rows;
  const fetchMock = vi.fn(async (input: string | URL, init?: RequestInit & { next?: { revalidate?: number } }) => {
    void init;
    if (answer === "down") return new Response("bad gateway", { status: 502 });
    const url = new URL(String(input));
    const include = url.searchParams.get("include");
    const page = Number(url.searchParams.get("page") ?? 1);
    const list = include ? answer.filter((r) => include.split(",").includes(String(r[0]))) : answer.slice((page - 1) * 100, page * 100);
    return new Response(JSON.stringify(list.map(storeProduct)), { status: 200, headers: { "content-type": "application/json" } });
  });
  let catalog: typeof import("@/lib/catalog");
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const error = vi.spyOn(console, "error").mockImplementation(() => {});

  beforeAll(async () => {
    process.env.WOO_URL = "https://shop.example";
    process.env.WOO_CONSUMER_KEY = "";
    process.env.WOO_CONSUMER_SECRET = "";
    vi.stubGlobal("fetch", fetchMock);
    vi.resetModules();
    catalog = await import("@/lib/catalog");
  });
  afterEach(() => {
    answer = rows;
    fetchMock.mockClear();
    warn.mockClear();
    error.mockClear();
  });
  afterAll(() => {
    vi.unstubAllGlobals();
    warn.mockRestore();
    error.mockRestore();
    for (const [k, v] of [["WOO_URL", saved.url], ["WOO_CONSUMER_KEY", saved.key], ["WOO_CONSUMER_SECRET", saved.secret]] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    vi.resetModules();
  });

  it("reads both pages of the store and asks for a 60-second revalidation on every read", async () => {
    await catalog.getSellableCatalog();
    const urls = fetchMock.mock.calls.map((c) => String(c[0]));
    expect(urls.filter((u) => u.includes("search=maxycell")).map((u) => new URL(u).searchParams.get("page"))).toEqual(["1", "2"]);
    for (const call of fetchMock.mock.calls) expect(call[1]?.next?.revalidate).toBe(60);
    expect((await import("@/lib/woocommerce")).STORE_REVALIDATE_SECONDS).toBe(60);
  });
  it("sells the packs the store added, at the store's prices, with no hand-set id", async () => {
    const all = await catalog.getSellableCatalog();
    const p = (s: string) => all.find((x) => x.sku === s)!;
    expect(p("MXC-CR2450-12")).toMatchObject({ wooId: 10617, price: 140, inStock: true });
    expect(p("MXC-23A-10")).toMatchObject({ wooId: 10692, price: 175, inStock: true, cards: 2, packSize: 10 });
    expect(p("MXC-4LR44-25")).toMatchObject({ wooId: 10737, price: 490, inStock: true });
    expect(p("MXC-23A-5")).toMatchObject({ wooId: 8356, price: 85 });
    expect(p("MXC-23A-10").comingSoon).toBeUndefined();
    const model = (await catalog.getCatalogModel("23a"))!;
    expect(model.options.map((o) => [o.cards, o.price, Boolean(o.comingSoon)])).toEqual([[1, 85, false], [2, 175, false], [3, 265, false], [4, 355, false], [5, 445, false]]);
    expect(model.face.packInfo).toEqual({ options: 5, sellable: 5, inStock: true, fromPrice: 85 });
  });
  it("shows CR1225 (every pack), CR2016 and the 27A + CR2430 set as Yakında: the store has no product for them", async () => {
    const all = await catalog.getSellableCatalog();
    expect(all.filter((p) => p.comingSoon).map((p) => p.sku).sort()).toEqual([
      "MXC-CR1225-12", "MXC-CR1225-18", "MXC-CR1225-24", "MXC-CR1225-30", "MXC-CR1225-6",
      "MXC-CR2016-12", "MXC-CR2016-18", "MXC-CR2016-24", "MXC-CR2016-30", "MXC-CR2016-6",
      "MXC-SET-27A-CR2430",
    ]);
    expect(all.filter((p) => p.comingSoon).every((p) => !p.inStock && !p.wooId)).toBe(true);
    // The dead id 8970 is not asked for any more.
    expect(fetchMock.mock.calls.some((c) => String(c[0]).includes("8970"))).toBe(false);
  });
  it("reports a clean binding: 92 of 100 packs bound, 57 of them by store SKU, nothing unmatched", async () => {
    const r = await catalog.getCatalogReport();
    expect(r.source).toBe("store");
    expect(r).toMatchObject({ total: 27, bound: 24, unboundSkus: ["MXC-CR1225-6", "MXC-CR2016-6", "MXC-SET-27A-CR2430"], unmatchedStoreProducts: [], storeSkuIssues: [] });
    expect(r.packs).toMatchObject({ total: 100, bound: 92, boundByStoreSku: 57, missing: [], conflicts: [] });
  });
  it("lists a newly added store product no site SKU knows, with its id, SKU and title", async () => {
    answer = [...rows, [20500, "KD-MAXY-CR3032-6", "MaxyCell CR3032 Lityum D&#252;ğme Pil 3V 6&#8217;lı", 120, true], [20501, "B0NEW", "Maxycell LR03 AAA Alkalin Kalem Pil – 4 Adet", 60, false]];
    const r = await catalog.getCatalogReport();
    expect(r.unmatchedStoreProducts).toEqual([
      { id: 20500, sku: "KD-MAXY-CR3032-6", name: "MaxyCell CR3032 Lityum Düğme Pil 3V 6’lı", inStock: true },
      { id: 20501, sku: "B0NEW", name: "Maxycell LR03 AAA Alkalin Kalem Pil – 4 Adet", inStock: false },
    ]);
    expect(warn.mock.calls.map((c) => String(c[0])).join("\n")).toContain("2 store Maxycell products are not bound to any site SKU: 20500 KD-MAXY-CR3032-6, 20501 B0NEW");
  });
  it("reports a store product whose title contradicts its SKU and keeps that pack Yakında", async () => {
    answer = rows.map((r): Row => (r[0] === 10617 ? [r[0], r[1], "MaxyCell CR2450 Lityum Düğme Pil 3V 18&#8217;li (3 Kart)", r[3], r[4]] : r));
    const r = await catalog.getCatalogReport();
    expect(r.storeSkuIssues).toEqual([{ id: 10617, storeSku: "KD-MAXY-CR2450-12", name: "MaxyCell CR2450 Lityum Düğme Pil 3V 18’li (3 Kart)", sku: "MXC-CR2450-12", reason: "title_contradicts", titlePieces: 18 }]);
    expect(r.unmatchedStoreProducts.map((u) => u.id)).toEqual([10617]);
    expect(r.packs.bound).toBe(91);
    const all = await catalog.getSellableCatalog();
    expect(all.find((p) => p.sku === "MXC-CR2450-12")).toMatchObject({ comingSoon: true, inStock: false });
    // The 3-card pack keeps its own product.
    expect(all.find((p) => p.sku === "MXC-CR2450-18")).toMatchObject({ wooId: 10621, price: 190 });
  });
  it("keeps serving the last good answer when the store stops answering", async () => {
    const before = await catalog.getSellableCatalog();
    answer = "down";
    const during = await catalog.getSellableCatalog();
    expect(during).toEqual(before);
    expect(during.find((p) => p.sku === "MXC-23A-10")).toMatchObject({ wooId: 10692, price: 175, inStock: true });
    expect(error).toHaveBeenCalled();
  });
});
