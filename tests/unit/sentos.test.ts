import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { writeFile } from "node:fs/promises";
import { assertSafeSentosUrl, isDuplicateOrder, scrubDetail, SentosError } from "@/lib/sentosClient";
import { emptyState, istanbulDateTime, MAX_TRIES, planSync, sentosOrderFrom, sentosPhone, type OrderLookup, type SyncState } from "@/lib/sentosOrder";
import { createWooAdminClient, isMissingOrder, WooAdminError } from "@/lib/wooAdminClient";
import type { WooImportOrder } from "@/lib/orderImport";
import type { OrderLogRecord } from "@/lib/orderLog";
import { consentLine } from "@/lib/woostore";

const consent = consentLine({ at: "2026-12-04T09:00:00.000Z", version: "2026-12-01", ip: "203.0.113.9" });
const gmt = (ms: number) => new Date(ms).toISOString().slice(0, 19);

const wooOrder = (over: Partial<WooImportOrder> = {}): WooImportOrder => ({
  id: 401,
  number: "401",
  status: "processing",
  date_created_gmt: "2026-12-04T09:00:00",
  payment_method: "cod",
  customer_note: `Zile basmayın. ${consent}`,
  total: "339.80",
  shipping_total: "59.90",
  fee_lines: [{ total: "19.90" }],
  line_items: [
    { product_id: 9567, sku: "KD-MAXY-CR2032-6", name: "Maxycell CR2032", quantity: 2, price: 75, total: "150.00", total_tax: "30.00" },
    { product_id: 10504, sku: "KD-MAXY-CR2032-18", name: "Maxycell CR2032 3 kart", quantity: 1, total: "90.00", total_tax: "0" },
  ],
  billing: { first_name: "Ayşe", last_name: "Demir", phone: "+90 555 111 22 33", email: "ayse@example.com", address_1: "Bir Sok. 1", city: "Kadıköy", state: "TR34", postcode: "34710" },
  shipping: { first_name: "Ayşe", last_name: "Demir", address_1: "Bir Sok. 1", city: "Kadıköy", state: "TR34" },
  ...over,
});

describe("Sentos order rules", () => {
  it("reads a store order as a Sentos order: channel, store SKUs, gross prices, Türkiye time, buyer and only the buyer's note", () => {
    const r = sentosOrderFrom(wooOrder(), 7, 3, (c) => (c === "TR34" ? "İstanbul" : c));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.body).toMatchObject({
      order_id: "maxycell-401",
      order_code: "MXY-401",
      status: 1,
      channel_id: 7,
      order_date: "2026-12-04 12:00:00",
      currency: "TL",
      payment_method: "CASH_ON_DELIVERY",
      shipping_total: 59.9,
      service_fee: 19.9,
      note: "Zile basmayın. · teknokalite sipariş #401",
      customer: { name: "Ayşe Demir", mail_address: "ayse@example.com", phone: "05551112233" },
      shipment_address: { name: "Ayşe Demir", phone: "05551112233", address: "Bir Sok. 1", country: "Türkiye", city: "İstanbul", district: "Kadıköy" },
      invoice_address: { zipCode: "34710" },
    });
    expect(r.body.lines).toEqual([
      { warehouse_id: 3, quantity: 2, price: 90, product_id: null, sku: "KD-MAXY-CR2032-6", name: "Maxycell CR2032" },
      { warehouse_id: 3, quantity: 1, price: 90, product_id: null, sku: "KD-MAXY-CR2032-18", name: "Maxycell CR2032 3 kart" },
    ]);
    expect(JSON.stringify(r.body)).not.toContain("Onay: sözleşme");
  });

  it("maps every payment choice, and refuses rather than sending an incomplete order", () => {
    const pay = (o: Partial<WooImportOrder>) => {
      const r = sentosOrderFrom(wooOrder(o), 1, 1);
      return r.ok ? r.body.payment_method : r.reason;
    };
    expect(pay({ payment_method: "cod", customer_note: `Kapıda kartla ödeme talep edildi. ${consent}` })).toBe("CREDIT_CARD_ON_DELIVERY");
    expect(pay({ payment_method: "bacs" })).toBe("MONEY_ORDER");
    expect(pay({ payment_method: "iyzico" })).toBe("CREDIT_CARD");
    expect(sentosOrderFrom(wooOrder({ billing: { ...wooOrder().billing, email: "" } }), 1, 1)).toEqual({ ok: false, reason: "müşteri e-postası yok" });
    expect(sentosOrderFrom(wooOrder({ billing: { ...wooOrder().billing, phone: "123" } }), 1, 1)).toEqual({ ok: false, reason: "telefon numarası okunamadı" });
    expect(sentosOrderFrom(wooOrder({ line_items: [{ product_id: 1, name: "x", quantity: 1, total: "10" }] }), 1, 1)).toEqual({ ok: false, reason: "1 üründe mağaza stok kodu (SKU) yok" });
    expect(sentosPhone("0555 111 22 33")).toBe("05551112233");
    expect(sentosPhone("5551112233")).toBe("05551112233");
    expect(istanbulDateTime("2026-12-31T22:30:00.000Z")).toBe("2027-01-01 01:30:00");
  });

  it("plans: only paid/accepted orders after switch-on and inside the window, once; cancels what was undone; parks stuck ones", () => {
    const now = Date.parse("2026-12-04T10:00:00Z");
    const since = Date.parse("2026-12-01T00:00:00Z");
    const state: SyncState = {
      ...emptyState(),
      orders: {
        "10": { sentosId: 900, sentAt: "2026-12-02T10:00:00Z" },
        "11": { sentAt: "2026-12-02T10:00:00Z", lastError: "Sentos'ta zaten vardı" },
        "12": { tries: MAX_TRIES, lastError: "x" },
        "13": { sentosId: 901, sentAt: "2026-12-02T10:00:00Z", cancelledAt: "2026-12-03T10:00:00Z" },
      },
    };
    const o = (id: number, status: string, at = "2026-12-03T10:00:00") => wooOrder({ id, number: String(id), status, date_created_gmt: at });
    const plan = planSync(
      [o(2, "processing", "2026-12-03T12:00:00"), o(1, "completed"), o(3, "on-hold"), o(4, "pending"), o(5, "processing", "2026-11-30T10:00:00"), o(10, "cancelled"), o(11, "refunded"), o(12, "processing"), o(13, "cancelled"), o(14, "processing")],
      state,
      since,
      now,
    );
    expect(plan.send.map((x) => x.id)).toEqual([1, 14, 2]);
    expect(plan.undo).toEqual([{ wooId: "10", sentosId: 900, status: "cancelled" }]);
    expect(plan.undoByHand).toEqual([{ wooId: "11", status: "refunded" }]);
    expect(plan.stuck).toEqual(["12"]);
  });

  it("plans a sent order the store's list left out only on the store's own word, read one by one", () => {
    const now = Date.parse("2026-12-04T10:00:00Z");
    const since = Date.parse("2026-12-01T00:00:00Z");
    const sent = (sentosId: number, extra: Partial<SyncState["orders"][string]> = {}) => ({ sentosId, sentAt: "2026-12-02T10:00:00Z", ...extra });
    const state: SyncState = {
      ...emptyState(),
      orders: {
        "20": sent(920),
        "21": sent(921),
        "22": sent(922),
        "23": sent(923),
        "24": sent(924, { unlisted: "shipped", lookedAt: "2026-12-04T09:00:00Z" }),
        "25": sent(925, { unlisted: "shipped" }),
        "26": sent(926),
      },
    };
    const open = ["20", "21", "22", "23", "24", "25", "26"];
    // 25 is back in the list (a listed status); the others are missing from it.
    const store = [wooOrder({ id: 25, number: "25", status: "completed" })];

    // Missing proves nothing: nothing is cancelled, all are to be read (except 24, shown to the owner and read an hour ago).
    const before = planSync(store, state, since, now, open);
    expect(before.undo).toEqual([]);
    expect(before.undoByHand).toEqual([]);
    expect(before.lookup).toEqual(["20", "21", "22", "23", "26"]);
    expect(before.unflag).toEqual(["25"]);

    const looked = new Map<string, OrderLookup>([
      ["20", "gone"],
      ["21", { status: "trash" }],
      ["22", { status: "refunded" }],
      ["23", { status: "kargo<b>-verildi</b>" }],
    ]);
    const plan = planSync(store, state, since, now, open, looked);
    expect(plan.undo).toEqual([
      { wooId: "20", sentosId: 920, status: "deleted" },
      { wooId: "21", sentosId: 921, status: "trash" },
      { wooId: "22", sentosId: 922, status: "refunded" },
    ]);
    // Any other status: not cancelled, flagged for the owner (the slug kept plain).
    expect(plan.unlisted).toEqual([{ wooId: "23", status: "kargob-verildib" }]);
    expect(plan.undoByHand).toEqual([]);
    // 26 was not read this run (the cap): it waits.
    expect(plan.lookup).toEqual(["26"]);
  });

  it("reads least recently read first, never reads a by-hand cancellation again, and re-reads an unlisted order once a day", () => {
    const now = Date.parse("2026-12-04T10:00:00Z");
    const since = Date.parse("2026-12-01T00:00:00Z");
    const sentAt = "2026-12-02T10:00:00Z";
    const state: SyncState = {
      ...emptyState(),
      orders: {
        "30": { sentosId: 930, sentAt, lookedAt: "2026-12-04T09:50:00Z" }, // read last run (and failed)
        "31": { sentosId: 931, sentAt }, // never read
        "32": { sentosId: 932, sentAt, lookedAt: "2026-12-04T09:40:00Z" },
        "33": { sentAt, byHand: "deleted" }, // no Sentos id: the owner cancels it by hand
        "34": { sentosId: 934, sentAt, cancelTries: MAX_TRIES, byHand: "trash" },
        "35": { sentosId: 935, sentAt, unlisted: "shipped", lookedAt: "2026-12-03T09:59:00Z" }, // a day and a minute ago
        "36": { sentosId: 936, sentAt, unlisted: "shipped", lookedAt: "2026-12-03T10:30:00Z" }, // 23.5 hours ago
      },
    };
    const open = Object.keys(state.orders);

    const before = planSync([], state, since, now, open);
    expect(before.lookup).toEqual(["31", "35", "32", "30"]);

    // The unlisted one is in the trash by now: cancelled, and its flag dropped.
    const plan = planSync([], state, since, now, open, new Map<string, OrderLookup>([["31", "gone"], ["35", { status: "trash" }]]));
    expect(plan.undo).toEqual([
      { wooId: "31", sentosId: 931, status: "deleted" },
      { wooId: "35", sentosId: 935, status: "trash" },
    ]);
    expect(plan.unflag).toEqual(["35"]);
    expect(plan.lookup).toEqual(["32", "30"]);

    // A by-hand one back in the list: live again, the flag goes; still undone there, it stays with the owner.
    const listed = planSync([wooOrder({ id: 33, number: "33", status: "processing" }), wooOrder({ id: 34, number: "34", status: "cancelled" })], state, since, now, open);
    expect(listed.unflag).toEqual(["33"]);
    expect(listed.undoByHand).toEqual([{ wooId: "34", status: "cancelled" }]);
    expect(listed.send).toEqual([]);
  });

  it("reads one store order's status with a minimal field set, and takes only the store's own 'no such order' as deleted", async () => {
    const urls: string[] = [];
    let answer: { code: number; body: unknown } = { code: 200, body: { id: 5, status: "shipped" } };
    const c = createWooAdminClient({
      url: "https://store.example",
      key: "ck",
      secret: "cs",
      fetchImpl: (async (u: string | URL) => {
        urls.push(String(u));
        return new Response(JSON.stringify(answer.body), { status: answer.code, headers: { "Content-Type": "application/json" } });
      }) as typeof fetch,
    });
    expect(await c.getOrderStatus("5")).toEqual({ id: 5, status: "shipped" });
    expect(urls).toEqual(["https://store.example/wp-json/wc/v3/orders/5?_fields=id,status"]);

    const failure = async (code: number, body: unknown) => {
      answer = { code, body };
      return c.getOrderStatus("5").then(
        () => undefined,
        (e: unknown) => e,
      );
    };
    const gone = await failure(404, { code: "woocommerce_rest_shop_order_invalid_id", message: "Invalid ID.", data: { status: 404 } });
    expect(gone).toBeInstanceOf(WooAdminError);
    expect(isMissingOrder(gone)).toBe(true);
    // Not proof: a 404 from WordPress itself (WooCommerce off), an outage, a refused key, a 200 without a status.
    expect(isMissingOrder(await failure(404, { code: "rest_no_route" }))).toBe(false);
    expect(isMissingOrder(await failure(503, { message: "Service Unavailable" }))).toBe(false);
    expect(isMissingOrder(await failure(401, { code: "woocommerce_rest_cannot_view" }))).toBe(false);
    for (const body of [{}, { id: 6, status: "trash" }]) {
      answer = { code: 200, body };
      const odd = await c.getOrderStatus("5").catch((e: unknown) => e);
      expect(odd).toBeInstanceOf(WooAdminError);
      expect(isMissingOrder(odd)).toBe(false);
    }
    await expect(c.getOrderStatus("../products")).rejects.toThrow(/invalid order id/);
  });

  it("only talks to a *.sentos.com.tr address over https (or a local test server) and knows Sentos's duplicate answer", () => {
    expect(assertSafeSentosUrl("https://kalidekor.sentos.com.tr/")).toBe("https://kalidekor.sentos.com.tr");
    for (const bad of ["http://kalidekor.sentos.com.tr", "https://sentos.com.tr.evil.example", "https://evil.example", "http://127.0.0.1:9"]) expect(() => assertSafeSentosUrl(bad)).toThrow(/SENTOS_URL/);
    expect(assertSafeSentosUrl("http://127.0.0.1:9", true)).toBe("http://127.0.0.1:9");
    expect(isDuplicateOrder(new SentosError(422, "/orders", '{"order_id":["The order id has already been taken."]}'))).toBe(true);
    expect(isDuplicateOrder(new SentosError(409, "/orders", "Sipariş kodu daha önce kaydedilmiş"))).toBe(true);
    expect(isDuplicateOrder(new SentosError(422, "/orders", '{"lines.0.price":["required"]}'))).toBe(false);
    expect(isDuplicateOrder(new SentosError(422, "/orders", '{"channel_id":["The selected channel id does not exist."]}'))).toBe(false);
    expect(isDuplicateOrder(new SentosError(500, "/orders", "order_id already taken"))).toBe(false);
  });

  it("never carries customer e-mails or phone numbers in an error text", () => {
    const e = new SentosError(422, "/orders", '{"customer.mail_address":["ayse.demir@example.com is invalid"],"phone":["0555 111 22 33 too long"]}');
    expect(e.detail).not.toMatch(/ayse|example\.com|555/);
    expect(e.message).not.toMatch(/ayse|555/);
    expect(scrubDetail("x".repeat(1000))).toHaveLength(300);
  });
});

// ------------------------------------------------------------------ end to end: fake store + fake Sentos

interface FakeWoo {
  status: string;
  created: string;
  payment: string;
}
const woo = new Map<number, FakeWoo>();
/**
 * Like WooCommerce: the list (status=any) leaves out statuses registered with exclude_from_search (trash, and here a
 * cargo plugin's own "shipped"); GET /orders/{id} sees every status and answers 404 woocommerce_rest_shop_order_invalid_id
 * for an id it does not know.
 */
const HIDDEN_FROM_LIST = new Set(["trash", "shipped"]);
const wooSingle = {
  /** Ids read one by one, in order. */
  reads: [] as string[],
  /** "outage" = 503, "noroute" = 404 rest_no_route (plugin switched off, wrong address). */
  mode: undefined as "outage" | "noroute" | undefined,
  /** Orders whose own read always fails with this HTTP code (a plugin breaks on them, a firewall refuses them). */
  broken: new Map<string, number>(),
};
const sentos = {
  channels: [] as { id: number; name: string; order_prefix: string }[],
  orders: new Map<string, { id: number; body: Record<string, unknown> }>(),
  calls: [] as string[],
  deny: false,
  /** Next POST /orders answers: "outage" = 503 without creating, "lost" = creates it but answers 503, "refuse" = 422 validation. */
  next: [] as ("outage" | "lost" | "refuse")[],
};
let server: http.Server;
let base = "";

beforeAll(async () => {
  server = http.createServer(async (req, res) => {
    const url = new URL(req.url!, "http://x");
    let raw = "";
    for await (const c of req) raw += c;
    const send = (code: number, body: unknown) => {
      res.writeHead(code, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    };
    const auth = Buffer.from((req.headers.authorization ?? "").replace(/^Basic /, ""), "base64").toString();
    if (url.pathname.startsWith("/wp-json/wc/v3/orders")) {
      if (!auth.startsWith("ck_read:")) return send(401, { code: "woocommerce_rest_cannot_view" });
      const one = url.pathname.match(/^\/wp-json\/wc\/v3\/orders\/(\d+)$/);
      if (one && req.method === "GET") {
        wooSingle.reads.push(one[1]);
        if (wooSingle.mode === "outage") return send(503, { message: "Service Unavailable" });
        if (wooSingle.mode === "noroute") return send(404, { code: "rest_no_route", message: "No route was found matching the URL and request method." });
        const broken = wooSingle.broken.get(one[1]);
        if (broken) return send(broken, { code: broken === 403 ? "rest_forbidden" : "internal_server_error", message: "x" });
        const w = woo.get(Number(one[1]));
        if (!w) return send(404, { code: "woocommerce_rest_shop_order_invalid_id", message: "Invalid ID.", data: { status: 404 } });
        return send(200, { id: Number(one[1]), status: w.status });
      }
      const ids = (url.searchParams.get("include") ?? "").split(",").filter(Boolean).map(Number);
      return send(
        200,
        ids.filter((id) => woo.has(id) && !HIDDEN_FROM_LIST.has(woo.get(id)!.status)).map((id) => {
          const w = woo.get(id)!;
          return wooOrder({ id, number: String(id), status: w.status, date_created_gmt: w.created, payment_method: w.payment });
        }),
      );
    }
    if (!url.pathname.startsWith("/api/")) return send(404, {});
    sentos.calls.push(`${req.method} ${url.pathname}`);
    if (sentos.deny || auth !== "sentos_key:sentos_secret") return send(401, { message: "Unauthenticated." });
    if (url.pathname === "/api/sales-channels" && req.method === "GET") return send(200, sentos.channels);
    if (url.pathname === "/api/sales-channels" && req.method === "POST") {
      const b = JSON.parse(raw);
      const ch = { id: 40 + sentos.channels.length, ...b };
      sentos.channels.push(ch);
      return send(201, ch);
    }
    if (url.pathname === "/api/warehouses") return send(200, [{ id: 3, name: "Ana depo" }]);
    if (url.pathname === "/api/orders" && req.method === "POST") {
      const b = JSON.parse(raw);
      const mode = sentos.next.shift();
      if (mode === "outage") return send(503, { message: "Service Unavailable" });
      if (mode === "refuse") return send(422, { errors: { "lines.0.sku": ["Ürün bulunamadı"] } });
      if (mode === "lost") {
        sentos.orders.set(b.order_id, { id: 7000 + sentos.orders.size, body: b });
        return send(503, { message: "gateway timeout" });
      }
      if (sentos.orders.has(b.order_id)) return send(422, { errors: { order_id: ["The order id has already been taken."] } });
      const id = 7000 + sentos.orders.size;
      sentos.orders.set(b.order_id, { id, body: b });
      return send(200, { errors: [], order: { id, order_id: b.order_id, order_code: b.order_code, source: "B2C", shop: "Maxycell", shop_id: b.channel_id } });
    }
    const m = url.pathname.match(/^\/api\/orders\/(\d+)$/);
    if (m && req.method === "PUT") {
      const hit = [...sentos.orders.values()].find((o) => o.id === Number(m[1]));
      if (!hit) return send(404, { message: "not found" });
      hit.body = { ...hit.body, ...JSON.parse(raw) };
      return send(200, { status: true });
    }
    return send(404, {});
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

const logRec = (id: string, createdAt: string, payment: OrderLogRecord["payment"]): OrderLogRecord => ({
  v: 1,
  id,
  number: id,
  createdAt,
  mode: "store-api",
  payment,
  status: "processing",
  totals: { items: 240, shipping: 59.9, fees: 0, total: 299.9 },
  lines: [{ sku: "MXC-CR2032-6", name: "CR2032", cards: 1, pieces: 6, qty: 1, unitPrice: 90 }],
  customer: { name: "Ayşe Demir", phone: "05551112233", email: "ayse@example.com" },
  address: { line1: "Bir Sok. 1", district: "Kadıköy", city: "İstanbul" },
});

describe("Sentos hand-off end to end (fake store and fake Sentos, temp DATA_DIR)", () => {
  let dir: string;
  const load = async (push = "1") => {
    vi.stubEnv("WOO_URL", base);
    vi.stubEnv("WOO_ADMIN_KEY", "ck_read");
    vi.stubEnv("WOO_ADMIN_SECRET", "cs_read");
    vi.stubEnv("SENTOS_URL", base);
    vi.stubEnv("SENTOS_API_KEY", "sentos_key");
    vi.stubEnv("SENTOS_API_SECRET", "sentos_secret");
    vi.stubEnv("SENTOS_ORDER_PUSH", push);
    vi.stubEnv("SENTOS_CHANNEL_ID", "");
    vi.stubEnv("SENTOS_WAREHOUSE_ID", "");
    vi.stubEnv("DATA_DIR", dir);
    vi.resetModules();
    return { s: await import("@/lib/sentos"), log: await import("@/lib/orderLog") };
  };

  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "mxc-sentos-"));
    woo.clear();
    wooSingle.reads = [];
    wooSingle.mode = undefined;
    wooSingle.broken.clear();
    sentos.channels = [];
    sentos.orders.clear();
    sentos.calls = [];
    sentos.deny = false;
    sentos.next = [];
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.resetModules();
    await rm(dir, { recursive: true, force: true });
  });

  it("creates the Maxycell channel once, sends paid/accepted orders once, skips unpaid ones, and cancels with stock back", async () => {
    const { s, log } = await load();
    const now = Date.now();
    const at = new Date(now - 60_000).toISOString();
    for (const [id, pay] of [["501", "cod"], ["502", "bacs"], ["503", "card"]] as const) await log.appendOrderLog(logRec(id, at, pay), dir);
    woo.set(501, { status: "processing", created: gmt(now - 60_000), payment: "cod" });
    woo.set(502, { status: "on-hold", created: gmt(now - 60_000), payment: "bacs" });
    woo.set(503, { status: "processing", created: gmt(now - 60_000), payment: "iyzico" });

    // No channel yet: sending refuses and says what to do.
    expect(await s.syncSentos("baba@example.com")).toMatchObject({ ok: false, status: 409 });
    expect(await s.ensureSentosChannel("baba@example.com")).toMatchObject({ ok: true });
    expect(sentos.channels).toEqual([expect.objectContaining({ id: 40, name: "Maxycell", order_prefix: "MXY-" })]);
    // Pressing again finds it instead of opening a second one.
    expect((await s.ensureSentosChannel("baba@example.com")).message).toMatch(/zaten vardı/);
    expect(sentos.channels).toHaveLength(1);

    const first = await s.syncSentos("baba@example.com");
    expect(first).toMatchObject({ ok: true, sent: 2, failed: 0 });
    expect([...sentos.orders.keys()].sort()).toEqual(["maxycell-501", "maxycell-503"]);
    expect(sentos.orders.get("maxycell-501")!.body).toMatchObject({ channel_id: 40, payment_method: "CASH_ON_DELIVERY", lines: [expect.objectContaining({ warehouse_id: 3, sku: "KD-MAXY-CR2032-6" }), expect.anything()] });
    expect(sentos.orders.get("maxycell-503")!.body).toMatchObject({ payment_method: "CREDIT_CARD" });

    // Nothing twice.
    expect(await s.syncSentos("(zamanlanmış görev)")).toMatchObject({ ok: true, sent: 0 });
    expect(sentos.orders.size).toBe(2);

    // The transfer is paid, the cash order is cancelled on the store.
    woo.get(502)!.status = "processing";
    woo.get(501)!.status = "cancelled";
    expect(await s.syncSentos("(zamanlanmış görev)")).toMatchObject({ ok: true, sent: 1, undone: 1 });
    expect(sentos.orders.get("maxycell-502")!.body).toMatchObject({ payment_method: "MONEY_ORDER" });
    expect(sentos.orders.get("maxycell-501")!.body).toMatchObject({ status: 6, add_stock: true });

    // State file: private, ids and times only.
    const file = path.join(dir, s.SENTOS_STATE_FILE);
    expect((await stat(file)).mode & 0o777).toBe(0o600);
    const text = await readFile(file, "utf8");
    expect(text).not.toMatch(/ayse|Demir|0555|Kadıköy/);
    const panel = await s.sentosPanel(dir);
    expect(panel).toMatchObject({ configured: true, connection: "ok", push: true, storeKey: true, channel: { id: 40 }, sent: 3, cancelled: 1, problems: [] });
    const audit = await readFile(path.join(dir, "admin-audit.jsonl"), "utf8");
    expect(audit).toContain('"action":"sentos-sync"');
    expect(audit).not.toContain("ayse@example.com");
  });

  it("an order Sentos already has (an earlier try that timed out) counts as sent, not as a second order", async () => {
    const { s, log } = await load();
    const now = Date.now();
    await log.appendOrderLog(logRec("601", new Date(now - 60_000).toISOString(), "cod"), dir);
    woo.set(601, { status: "processing", created: gmt(now - 60_000), payment: "cod" });
    await s.ensureSentosChannel("x@example.com");
    sentos.orders.set("maxycell-601", { id: 7100, body: { order_id: "maxycell-601" } });
    expect(await s.syncSentos("x@example.com")).toMatchObject({ ok: true, sent: 1 });
    expect(sentos.orders.size).toBe(1);
  });

  it("never sends orders from before it was switched on, and does nothing while switched off or refused", async () => {
    const off = await load("");
    const now = Date.now();
    await off.log.appendOrderLog(logRec("701", new Date(now - 3 * 3_600_000).toISOString(), "cod"), dir);
    woo.set(701, { status: "processing", created: gmt(now - 3 * 3_600_000), payment: "cod" });
    expect(await off.s.syncSentos("x@example.com")).toMatchObject({ ok: false, status: 409 });
    expect(sentos.calls.filter((c) => c.startsWith("POST /api/orders"))).toEqual([]);

    const { s } = await load("1");
    await s.ensureSentosChannel("x@example.com");
    expect(await s.syncSentos("x@example.com")).toMatchObject({ ok: true, sent: 0 });
    expect(sentos.orders.size).toBe(0);

    sentos.deny = true;
    s.resetSentosState();
    expect(await s.probeSentos(dir, true)).toBe("denied");
  });
  it("a lost answer is not a second order: the next run is refused as a duplicate and recorded as sent; outages never count as tries", async () => {
    const { s, log } = await load();
    const now = Date.now();
    for (const id of ["801", "802"]) {
      await log.appendOrderLog(logRec(id, new Date(now - 60_000).toISOString(), "cod"), dir);
      woo.set(Number(id), { status: "processing", created: gmt(now - 60_000), payment: "cod" });
    }
    await s.ensureSentosChannel("x@example.com");
    sentos.next = ["lost"];
    const first = await s.syncSentos("x@example.com");
    expect(first).toMatchObject({ ok: false, sent: 0, failed: 0 });
    expect(first.message).toMatch(/yanıt vermiyor/);
    // The run stopped at the outage: 802 was not even tried.
    expect(sentos.calls.filter((c) => c === "POST /api/orders")).toHaveLength(1);
    let panel = await s.sentosPanel(dir);
    expect(panel.problems).toEqual([expect.objectContaining({ id: "801", kind: "uncertain" })]);

    // Five outages in a row: still not "stuck".
    for (let i = 0; i < 5; i++) {
      sentos.next = ["outage"];
      await s.syncSentos("(zamanlanmış görev)");
    }
    panel = await s.sentosPanel(dir);
    expect(panel.problems.map((p) => p.kind)).not.toContain("stuck");

    // Sentos is back: 801 is refused as a duplicate (it reached Sentos the first time), 802 goes through.
    expect(await s.syncSentos("(zamanlanmış görev)")).toMatchObject({ ok: true, sent: 2 });
    expect([...sentos.orders.keys()].sort()).toEqual(["maxycell-801", "maxycell-802"]);
    expect((await s.sentosPanel(dir)).problems).toEqual([]);
  });

  it("a definite refusal is tried three times and then waits for the owner", async () => {
    const { s, log } = await load();
    const now = Date.now();
    await log.appendOrderLog(logRec("811", new Date(now - 60_000).toISOString(), "cod"), dir);
    woo.set(811, { status: "processing", created: gmt(now - 60_000), payment: "cod" });
    await s.ensureSentosChannel("x@example.com");
    sentos.next = ["refuse", "refuse", "refuse", "refuse"];
    for (let i = 0; i < 4; i++) await s.syncSentos("(zamanlanmış görev)");
    expect(sentos.calls.filter((c) => c === "POST /api/orders")).toHaveLength(3);
    const panel = await s.sentosPanel(dir);
    expect(panel.problems).toEqual([expect.objectContaining({ id: "811", kind: "stuck" })]);
    expect(panel.problems[0].reason).toMatch(/kabul etmedi \(422\)/);
  });

  it("switching off and on again does not send the orders of the off period", async () => {
    let { s, log } = await load("1");
    const now = Date.now();
    await s.ensureSentosChannel("x@example.com");
    expect(await s.syncSentos("x@example.com", undefined, dir, now - 5 * 3_600_000)).toMatchObject({ ok: true });
    ({ s, log } = await load(""));
    expect(await s.syncSentos("(zamanlanmış görev)", undefined, dir, now - 4 * 3_600_000)).toMatchObject({ ok: false, status: 409 });
    // An order while it was off.
    await log.appendOrderLog(logRec("821", new Date(now - 3 * 3_600_000).toISOString(), "cod"), dir);
    woo.set(821, { status: "processing", created: gmt(now - 3 * 3_600_000), payment: "cod" });
    ({ s } = await load("1"));
    expect(await s.syncSentos("x@example.com", undefined, dir, now)).toMatchObject({ ok: true, sent: 0 });
    expect(sentos.orders.size).toBe(0);
  });

  it("a sent order that is trashed or deleted on the store is cancelled in Sentos too", async () => {
    const { s, log } = await load();
    const now = Date.now();
    await log.appendOrderLog(logRec("831", new Date(now - 60_000).toISOString(), "cod"), dir);
    woo.set(831, { status: "processing", created: gmt(now - 60_000), payment: "cod" });
    await s.ensureSentosChannel("x@example.com");
    expect(await s.syncSentos("x@example.com")).toMatchObject({ sent: 1 });
    woo.delete(831);
    expect(await s.syncSentos("x@example.com")).toMatchObject({ ok: true, undone: 1 });
    expect(sentos.orders.get("maxycell-831")!.body).toMatchObject({ status: 6, add_stock: true });
  });

  const sendAll = async (ids: string[]) => {
    const { s, log } = await load();
    const now = Date.now();
    for (const id of ids) {
      await log.appendOrderLog(logRec(id, new Date(now - 60_000).toISOString(), "cod"), dir);
      woo.set(Number(id), { status: "processing", created: gmt(now - 60_000), payment: "cod" });
    }
    await s.ensureSentosChannel("x@example.com");
    let sent = 0;
    for (let i = 0; i < 3 && sent < ids.length; i++) sent += (await s.syncSentos("x@example.com")).sent ?? 0;
    expect(sent).toBe(ids.length);
    wooSingle.reads = [];
    return s;
  };
  const cancelPuts = () => sentos.calls.filter((c) => c.startsWith("PUT /api/orders/"));

  it("a deleted order (the store's own 404) and a trashed one are cancelled after a one-by-one read", async () => {
    const s = await sendAll(["835", "836"]);
    woo.delete(835);
    woo.get(836)!.status = "trash";
    expect(await s.syncSentos("x@example.com")).toMatchObject({ ok: true, undone: 2, failed: 0 });
    expect(wooSingle.reads).toEqual(["835", "836"]);
    expect(sentos.orders.get("maxycell-835")!.body).toMatchObject({ status: 6, add_stock: true });
    expect(sentos.orders.get("maxycell-836")!.body).toMatchObject({ status: 6, add_stock: true });
    expect((await s.sentosPanel(dir)).problems).toEqual([]);
  });

  it("an order in a status the store's list leaves out (a cargo plugin's \"shipped\") is not cancelled: it is shown to the owner and not read again every run", async () => {
    const s = await sendAll(["861"]);
    woo.get(861)!.status = "shipped";
    const run = await s.syncSentos("(zamanlanmış görev)");
    expect(run).toMatchObject({ ok: true, undone: 0, failed: 0 });
    expect(run.message).toMatch(/861 "shipped"/);
    expect(cancelPuts()).toEqual([]);
    expect(sentos.orders.get("maxycell-861")!.body).not.toHaveProperty("add_stock");
    let panel = await s.sentosPanel(dir);
    expect(panel.problems).toEqual([{ id: "861", kind: "unlisted", reason: 'mağazada "shipped" durumunda' }]);

    // Not read again on later runs (no endless retries); still shown.
    wooSingle.reads = [];
    await s.syncSentos("(zamanlanmış görev)");
    await s.syncSentos("(zamanlanmış görev)");
    expect(wooSingle.reads).toEqual([]);
    expect((await s.sentosPanel(dir)).problems).toEqual([expect.objectContaining({ id: "861", kind: "unlisted" })]);

    // Back in a listed status: the flag goes, and the list watches it again (a later cancellation is carried over).
    woo.get(861)!.status = "completed";
    await s.syncSentos("(zamanlanmış görev)");
    panel = await s.sentosPanel(dir);
    expect(panel.problems).toEqual([]);
    woo.get(861)!.status = "cancelled";
    expect(await s.syncSentos("(zamanlanmış görev)")).toMatchObject({ ok: true, undone: 1 });
    expect(sentos.orders.get("maxycell-861")!.body).toMatchObject({ status: 6, add_stock: true });
  });

  it("a failed one-by-one read (outage, or a 404 that is not WooCommerce's) cancels nothing and counts nothing", async () => {
    const s = await sendAll(["871", "872"]);
    woo.delete(871);
    woo.delete(872);
    wooSingle.mode = "outage";
    const run = await s.syncSentos("(zamanlanmış görev)");
    expect(run).toMatchObject({ ok: true, undone: 0, failed: 0 });
    expect(run.message).toMatch(/teknokalite #871 siparişinin durumu mağazadan okunamadı; iptal edilmedi/);
    expect(run.message).toMatch(/görünmeyen 1 siparişe sonraki çalışmada bakılacak/);
    expect((await s.sentosPanel(dir)).lastRun).toMatchObject({ ok: false });
    // The first failure stops the reads: an outage is not hammered.
    expect(wooSingle.reads).toEqual(["871"]);
    wooSingle.mode = "noroute";
    expect(await s.syncSentos("(zamanlanmış görev)")).toMatchObject({ undone: 0 });
    expect(cancelPuts()).toEqual([]);
    const state = await s.readSentosState(dir);
    expect(state.orders["871"]).not.toHaveProperty("cancelTries");
    expect(state.orders["871"]).not.toHaveProperty("unlisted");
    expect((await s.sentosPanel(dir)).problems).toEqual([]);

    // The store answers again: both are cancelled.
    wooSingle.mode = undefined;
    expect(await s.syncSentos("(zamanlanmış görev)")).toMatchObject({ ok: true, undone: 2 });
  });

  it("reads at most 10 missing orders a run and leaves the rest for the next", async () => {
    const ids = Array.from({ length: 12 }, (_, i) => String(881 + i));
    const s = await sendAll(ids);
    for (const id of ids) woo.delete(Number(id));
    const first = await s.syncSentos("(zamanlanmış görev)");
    expect(first).toMatchObject({ ok: true, undone: 10 });
    expect(first.message).toMatch(/görünmeyen 2 siparişe sonraki çalışmada bakılacak/);
    expect(wooSingle.reads).toHaveLength(10);
    expect(await s.syncSentos("(zamanlanmış görev)")).toMatchObject({ ok: true, undone: 2 });
    expect(wooSingle.reads).toHaveLength(12);
  });

  it("one order whose own read always fails holds up nobody: answers before it count, it goes to the back, and the run says which", async () => {
    const s = await sendAll(["900", "901", "902"]);
    woo.delete(900);
    // A plugin breaks on 901 (500), and the list leaves it out.
    woo.get(901)!.status = "shipped";
    wooSingle.broken.set("901", 500);
    woo.delete(902);

    const first = await s.syncSentos("(zamanlanmış görev)");
    // 900 was read before the failure: cancelled at once. 902 waits behind the failed read.
    expect(first).toMatchObject({ ok: true, undone: 1, failed: 0 });
    expect(wooSingle.reads).toEqual(["900", "901"]);
    expect(first.message).toMatch(/teknokalite #901 siparişinin durumu mağazadan okunamadı/);
    expect(sentos.orders.get("maxycell-900")!.body).toMatchObject({ status: 6, add_stock: true });
    let panel = await s.sentosPanel(dir);
    expect(panel.lastRun).toMatchObject({ ok: false });
    expect(panel.lastRun!.message).toMatch(/#901/);

    // Next run: 902 (never read) goes before 901 (read last run), so it is cancelled.
    wooSingle.reads = [];
    expect(await s.syncSentos("(zamanlanmış görev)")).toMatchObject({ undone: 1 });
    expect(wooSingle.reads).toEqual(["902", "901"]);
    expect(sentos.orders.get("maxycell-902")!.body).toMatchObject({ status: 6, add_stock: true });

    // 901 itself is never cancelled on a failed read, and counts no try.
    await s.syncSentos("(zamanlanmış görev)");
    expect(cancelPuts()).toHaveLength(2);
    expect(sentos.orders.get("maxycell-901")!.body).not.toHaveProperty("add_stock");
    expect((await s.readSentosState(dir)).orders["901"]).not.toHaveProperty("cancelTries");
    panel = await s.sentosPanel(dir);
    expect(panel.lastRun).toMatchObject({ ok: false });
    expect(panel.problems).toEqual([]);
  });

  it("an order the store refuses to show (403) is not taken for a refused store key", async () => {
    const s = await sendAll(["911"]);
    woo.get(911)!.status = "shipped";
    wooSingle.broken.set("911", 403);
    expect(await s.syncSentos("(zamanlanmış görev)")).toMatchObject({ ok: true, undone: 0 });
    expect(wooSingle.reads).toEqual(["911"]);
    const { storeCapability } = await import("@/lib/wooAdmin");
    expect(storeCapability().read).toBe("ok");
    expect((await s.sentosPanel(dir)).lastRun).toMatchObject({ ok: false });
  });

  it("an order whose cancellation must be done in Sentos by hand is read until that is known, then never again, and stays on the panel", async () => {
    const { s, log } = await load();
    const now = Date.now();
    for (const id of ["921", "922"]) {
      await log.appendOrderLog(logRec(id, new Date(now - 60_000).toISOString(), "cod"), dir);
      woo.set(Number(id), { status: "processing", created: gmt(now - 60_000), payment: "cod" });
    }
    await s.ensureSentosChannel("x@example.com");
    // Sentos already had 921 (an earlier try): recorded as sent, but without a Sentos id to cancel.
    sentos.orders.set("maxycell-921", { id: 7200, body: { order_id: "maxycell-921" } });
    expect(await s.syncSentos("x@example.com")).toMatchObject({ sent: 2 });
    // Both are deleted on the store; Sentos refuses the cancellation of 922 (it no longer has it).
    woo.delete(921);
    woo.delete(922);
    sentos.orders.delete("maxycell-922");
    wooSingle.reads = [];

    const first = await s.syncSentos("(zamanlanmış görev)");
    expect(first.message).toMatch(/1 iptal Sentos'ta elle yapılmalı \(teknokalite #921\)/);
    expect(wooSingle.reads).toEqual(["921", "922"]);
    // 922 is tried MAX_TRIES times, then left to the owner too.
    for (let i = 0; i < 6; i++) await s.syncSentos("(zamanlanmış görev)");
    expect(wooSingle.reads).toEqual(["921", "922", "922", "922", "922"]);
    expect(cancelPuts()).toHaveLength(MAX_TRIES);
    const state = await s.readSentosState(dir);
    expect(state.orders["921"]).toMatchObject({ byHand: "deleted" });
    expect(state.orders["922"]).toMatchObject({ byHand: "deleted", cancelTries: MAX_TRIES });
    const panel = await s.sentosPanel(dir);
    expect(panel.problems).toEqual([
      { id: "921", kind: "byHand", reason: "mağazada silindi; Sentos'ta zaten vardı" },
      { id: "922", kind: "byHand", reason: expect.stringMatching(/^mağazada silindi; İptal: Sentos kabul etmedi \(404\)/) },
    ]);
  });

  it("an order flagged as not in the store's list is read again once a day: trashed by then, it is cancelled", async () => {
    const s = await sendAll(["961"]);
    const t0 = Date.now();
    const at = (hours: number) => t0 + hours * 3_600_000;
    woo.get(961)!.status = "shipped";
    expect((await s.syncSentos("(zamanlanmış görev)", undefined, dir, t0)).message).toMatch(/961 "shipped"/);
    expect(await s.syncSentos("(zamanlanmış görev)", undefined, dir, at(23))).toMatchObject({ undone: 0 });
    expect(wooSingle.reads).toEqual(["961"]);

    // A day later, still shipped: read once more, not announced again, still on the panel.
    const again = await s.syncSentos("(zamanlanmış görev)", undefined, dir, at(25));
    expect(wooSingle.reads).toEqual(["961", "961"]);
    expect(again.message).not.toMatch(/961/);
    expect((await s.sentosPanel(dir)).problems).toEqual([expect.objectContaining({ id: "961", kind: "unlisted" })]);

    // Trashed: not seen until the next daily read, then cancelled with the stock put back.
    woo.get(961)!.status = "trash";
    expect(await s.syncSentos("(zamanlanmış görev)", undefined, dir, at(26))).toMatchObject({ undone: 0 });
    expect(await s.syncSentos("(zamanlanmış görev)", undefined, dir, at(50))).toMatchObject({ ok: true, undone: 1 });
    expect(wooSingle.reads).toEqual(["961", "961", "961"]);
    expect(sentos.orders.get("maxycell-961")!.body).toMatchObject({ status: 6, add_stock: true });
    expect((await s.sentosPanel(dir)).problems).toEqual([]);
  });

  it("never sends a backfilled order, even one an earlier version started to send and never heard back about", async () => {
    const { s, log } = await load();
    const now = Date.now();
    const at = new Date(now - 60_000).toISOString();
    await log.mergeOrderLog([{ ...logRec("951", at, "cod"), importedAt: at }], dir);
    woo.set(951, { status: "processing", created: gmt(now - 60_000), payment: "cod" });
    await s.ensureSentosChannel("x@example.com");
    const state = await s.readSentosState(dir);
    state.since = new Date(now - 3_600_000).toISOString();
    state.orders["951"] = { uncertain: true, lastTry: at, lastError: "Sentos'a ulaşılamadı; sonra tekrar denenir." };
    await writeFile(path.join(dir, s.SENTOS_STATE_FILE), JSON.stringify(state), { mode: 0o600 });
    expect(await s.syncSentos("(zamanlanmış görev)")).toMatchObject({ ok: true, sent: 0 });
    expect(sentos.calls.filter((c) => c === "POST /api/orders")).toEqual([]);
    expect(sentos.orders.size).toBe(0);
  });

  it("never sends an order the backfill copied from the store (anyone can type its consent text on teknokalite)", async () => {
    const { s, log } = await load();
    const now = Date.now();
    const at = new Date(now - 60_000).toISOString();
    await log.mergeOrderLog([{ ...logRec("851", at, "cod"), importedAt: at }], dir);
    await log.appendOrderLog(logRec("852", at, "cod"), dir);
    for (const id of [851, 852]) woo.set(id, { status: "processing", created: gmt(now - 60_000), payment: "cod" });
    await s.ensureSentosChannel("x@example.com");
    expect(await s.syncSentos("x@example.com")).toMatchObject({ ok: true, sent: 1 });
    expect(await s.syncSentos("(zamanlanmış görev)")).toMatchObject({ ok: true, sent: 0 });
    expect([...sentos.orders.keys()]).toEqual(["maxycell-852"]);
  });

  it("an unreadable state file stops everything instead of resending the whole history", async () => {
    const { s, log } = await load();
    const now = Date.now();
    await log.appendOrderLog(logRec("841", new Date(now - 60_000).toISOString(), "cod"), dir);
    woo.set(841, { status: "processing", created: gmt(now - 60_000), payment: "cod" });
    await s.ensureSentosChannel("x@example.com");
    await writeFile(path.join(dir, s.SENTOS_STATE_FILE), "{broken", { mode: 0o600 });
    expect(await s.syncSentos("x@example.com")).toMatchObject({ ok: false, status: 500 });
    expect(sentos.calls.filter((c) => c === "POST /api/orders")).toHaveLength(0);
    expect(await s.sentosPanel(dir)).toMatchObject({ stateError: true });
  });
});

