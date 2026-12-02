import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { buyerNote, createdAtOf, importRecordFrom, isSiteOrder, paymentOf, planImport, SITE_CONSENT_MARK, type WooImportOrder } from "@/lib/orderImport";
import { mergeOrderLog, ORDER_LOG_FILE, readOrderLog, type OrderLogRecord } from "@/lib/orderLog";
import { consentLine } from "@/lib/woostore";

const consent = consentLine({ at: "2026-11-20T09:15:00.000Z", version: "2026-11-05", ip: "203.0.113.9" });

const catalog = [
  { sku: "MXC-CR2032-6", name: "Maxycell CR2032 3V Lityum Pil · 6'lı", wooId: 9567, cards: 1, packSize: 6 },
  { sku: "MXC-CR2032-18", name: "Maxycell CR2032 3V Lityum Pil · 3 kart (18 adet)", wooId: 10504, cards: 3, packSize: 18 },
];

const order = (over: Partial<WooImportOrder> = {}): WooImportOrder => ({
  id: 10612,
  number: "10612",
  status: "processing",
  date_created_gmt: "2026-11-20T09:15:00",
  date_created: "2026-11-20T12:15:00",
  payment_method: "cod",
  customer_note: `Zile basmayın. ${consent}`,
  total: "449.90",
  shipping_total: "59.90",
  fee_lines: [],
  line_items: [
    { product_id: 9567, sku: "KD-MAXY-CR2032", name: "CR2032", quantity: 2, price: 90, total: "180.00" },
    { product_id: 10504, sku: "KD-MAXY-CR2032-18", name: "CR2032 3 kart", quantity: 1, price: 190, total: "190.00" },
  ],
  billing: { first_name: "Ayşe", last_name: "Demir", phone: "05551112233", email: "ayse@example.com", address_1: "Bir Sok. 1", city: "Kadıköy", state: "TR34", postcode: "34710" },
  shipping: { first_name: "Ayşe", last_name: "Demir", address_1: "Bir Sok. 1", city: "Kadıköy", state: "TR34" },
  ...over,
});

describe("store order backfill: which orders", () => {
  it("knows this site's orders by the checkout's consent line, which consentLine() really writes", () => {
    expect(consent.startsWith(SITE_CONSENT_MARK)).toBe(true);
    expect(isSiteOrder(order())).toBe(true);
  });

  it("knows REST orders by their channel meta", () => {
    expect(isSiteOrder(order({ customer_note: "", meta_data: [{ key: "_maxycell_channel", value: "headless-storefront" }] }))).toBe(true);
  });

  it("leaves teknokalite's own customers out, even when they bought Maxycell", () => {
    expect(isSiteOrder(order({ customer_note: "Kapıya bırakın" }))).toBe(false);
    expect(isSiteOrder(order({ customer_note: undefined, meta_data: [{ key: "_maxycell_channel", value: "other" }] }))).toBe(false);
  });
});

describe("store order backfill: the record", () => {
  it("reads like a checkout record: site names, store prices, buyer, address and only the buyer's own note", () => {
    const r = importRecordFrom(order(), catalog, (c) => (c === "TR34" ? "İstanbul" : c))!;
    expect(r).toMatchObject({
      id: "10612",
      number: "10612",
      createdAt: "2026-11-20T09:15:00.000Z",
      mode: "store-api",
      payment: "cod",
      status: "processing",
      totals: { items: 370, shipping: 59.9, fees: 0, total: 449.9 },
      customer: { name: "Ayşe Demir", phone: "05551112233", email: "ayse@example.com" },
      address: { line1: "Bir Sok. 1", district: "Kadıköy", city: "İstanbul", postcode: "34710", note: "Zile basmayın." },
    });
    expect(r.lines).toEqual([
      { sku: "MXC-CR2032-6", name: "Maxycell CR2032 3V Lityum Pil · 6'lı", cards: 1, pieces: 6, qty: 2, unitPrice: 90 },
      { sku: "MXC-CR2032-18", name: "Maxycell CR2032 3V Lityum Pil · 3 kart (18 adet)", cards: 3, pieces: 18, qty: 1, unitPrice: 190 },
    ]);
    expect(r.importedAt).toBeTruthy();
  });

  it("keeps a line the catalog does not know under the store's name and price", () => {
    const r = importRecordFrom(order({ line_items: [{ product_id: 1, sku: "", name: "Eski ürün", quantity: 3, total: "150.00" }] }), catalog)!;
    expect(r.lines).toEqual([{ sku: "woo-1", name: "Eski ürün", cards: 1, qty: 3, unitPrice: 50 }]);
  });

  it("tells kapıda kartla from the note, havale and card from the gateway", () => {
    expect(paymentOf(order({ customer_note: `Kapıda kartla ödeme talep edildi. ${consent}` }))).toBe("cod_card");
    expect(paymentOf(order({ payment_method: "bacs" }))).toBe("bacs");
    expect(paymentOf(order({ payment_method: "iyzico" }))).toBe("card");
    expect(buyerNote(`Kapıda kartla ödeme talep edildi. ${consent}`)).toBeUndefined();
  });

  it("reads the store's UTC time, and its local time as Türkiye when that is all there is", () => {
    expect(createdAtOf(order())).toBe("2026-11-20T09:15:00.000Z");
    expect(createdAtOf(order({ date_created_gmt: undefined }))).toBe("2026-11-20T09:15:00.000Z");
    expect(importRecordFrom(order({ date_created_gmt: undefined, date_created: undefined }), catalog)).toBeUndefined();
  });

  it("plans only site orders that are not logged yet, oldest first, inside the retention window", () => {
    const store = [
      order({ id: 3, date_created_gmt: "2026-11-25T10:00:00" }),
      order({ id: 1, date_created_gmt: "2026-11-10T10:00:00" }),
      order({ id: 2, customer_note: "teknokalite müşterisi" }),
      order({ id: 4 }),
      order({ id: 5, date_created_gmt: "2025-01-01T00:00:00" }),
    ];
    const plan = planImport(store, new Set(["4"]), catalog, undefined, Date.parse("2025-12-02T00:00:00Z"));
    expect(plan).toMatchObject({ scanned: 5, siteOrders: 4, already: 1 });
    expect(plan.add.map((r) => r.id)).toEqual(["1", "3"]);
  });
});

describe("merging into the order log", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "mxc-import-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const rec = (id: string, createdAt: string): OrderLogRecord => importRecordFrom(order({ id: Number(id), date_created_gmt: createdAt.slice(0, 19) }), catalog)!;
  const now = Date.parse("2026-12-02T09:00:00Z");

  it("adds older orders in time order, skips ids already there, and keeps the file private", async () => {
    const existing = { ...rec("20", "2026-12-01T10:00:00Z"), importedAt: undefined };
    await writeFile(path.join(dir, ORDER_LOG_FILE), JSON.stringify(existing) + "\n");
    const added = await mergeOrderLog([rec("11", "2026-11-11T10:00:00Z"), rec("20", "2026-12-01T10:00:00Z"), rec("15", "2026-11-28T10:00:00Z")], dir, now);
    expect(added).toBe(2);
    expect((await readOrderLog(dir, now)).map((r) => r.id)).toEqual(["11", "15", "20"]);
    expect((await stat(path.join(dir, ORDER_LOG_FILE))).mode & 0o777).toBe(0o600);
    // running it again changes nothing
    expect(await mergeOrderLog([rec("11", "2026-11-11T10:00:00Z")], dir, now)).toBe(0);
    expect((await readFile(path.join(dir, ORDER_LOG_FILE), "utf8")).trim().split("\n")).toHaveLength(3);
  });

  it("creates the log when there is none yet", async () => {
    expect(await mergeOrderLog([rec("7", "2026-11-20T10:00:00Z")], dir, now)).toBe(1);
    expect((await readOrderLog(dir, now)).map((r) => r.id)).toEqual(["7"]);
  });
});
