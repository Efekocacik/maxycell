import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { writeFile } from "node:fs/promises";
import { assertSafeSentosUrl, isDuplicateOrder, scrubDetail, SentosError } from "@/lib/sentosClient";
import { emptyState, istanbulDateTime, MAX_TRIES, planSync, sentosOrderFrom, sentosPhone, type SyncState } from "@/lib/sentosOrder";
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
    expect(plan.undoByHand).toEqual(["11"]);
    expect(plan.stuck).toEqual(["12"]);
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
      const ids = (url.searchParams.get("include") ?? "").split(",").filter(Boolean).map(Number);
      return send(
        200,
        ids.filter((id) => woo.has(id)).map((id) => {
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

