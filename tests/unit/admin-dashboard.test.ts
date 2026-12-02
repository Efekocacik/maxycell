import { describe, expect, it } from "vitest";
import { addDays, istanbulDay, overview, shortLines, toRows, totals } from "@/lib/adminView";
import { boardColumn, boardOrders, buildNotices, buildOverview, dailyBars, dashRevenue, nextTask, statusMix, toDashOrder } from "@/lib/adminDashboard";
import { parseUi, uiCookie } from "@/lib/adminUi";
import type { OrderLogRecord } from "@/lib/orderLog";
import { overviewSeedRecords } from "../e2e/overviewSeed";

const DAY = 86_400_000;
const now = new Date("2026-12-02T09:00:00.000Z"); // 12:00 in Istanbul
const ago = (days: number, hours = 0) => new Date(now.getTime() - days * DAY - hours * 3_600_000).toISOString();

const rec = (id: string, over: Partial<OrderLogRecord> = {}): OrderLogRecord => ({
  v: 1,
  id,
  number: id,
  createdAt: now.toISOString(),
  mode: "store-api",
  payment: "cod",
  status: "processing",
  totals: { items: 180, shipping: 120, fees: 0, total: 300 },
  lines: [{ sku: "MXC-CR2032-6", name: "Maxycell CR2032 Lityum Düğme Pil", cards: 1, pieces: 6, qty: 2, unitPrice: 90 }],
  customer: { name: `Müşteri ${id}`, phone: "05321234567", email: `m${id}@example.com` },
  address: { line1: "Bir Sok. 1", district: "Çankaya", city: "Ankara" },
  ...over,
});

/** Newest first, as orderRecords returns them. */
const log: OrderLogRecord[] = [
  rec("12", { createdAt: ago(0, 1), payment: "card", status: "pending", totals: { items: 330, shipping: 120, fees: 0, total: 450 } }),
  rec("11", { createdAt: ago(0, 2) }),
  rec("10", { createdAt: ago(1), status: "on-hold", payment: "bacs", totals: { items: 80, shipping: 120, fees: 0, total: 200 } }),
  rec("9", { createdAt: ago(3), status: "processing" }),
  rec("8", { createdAt: ago(5), status: "completed", payment: "cod_card", totals: { items: 380, shipping: 120, fees: 0, total: 500 } }),
  rec("7", { createdAt: ago(6), status: "cancelled" }),
  rec("6", { createdAt: ago(9), status: "completed" }),
  rec("5", { createdAt: ago(12), status: "completed" }),
  rec("4", { createdAt: ago(20), status: "on-hold", payment: "bacs" }),
  rec("3", { createdAt: ago(40), status: "completed" }),
  rec("2", { createdAt: ago(45), status: "processing" }),
  rec("1", { createdAt: ago(60), status: "refunded" }),
];
/** The order log alone: every status is the one the order had when it was placed. */
const logRows = toRows(log);
/** The same orders with the store answering (a key is set): statuses are current. */
const storeSays = (records: OrderLogRecord[]) => new Map(records.map((r) => [r.id, { status: r.status }]));
const rows = toRows(log, storeSays(log));

describe("owner dashboard figures", () => {
  it("agrees with the order list's overview for today, 7 and 30 days (same rows, same revenue rule)", () => {
    const d = buildOverview(rows, now);
    const o = overview(rows, now);
    expect(d.periods.today).toEqual(o.today);
    expect(d.periods.week).toEqual(o.week);
    expect(d.periods.month).toEqual(o.month);
    expect(d.tasks).toEqual({ toShip: o.toShip, onHold: o.onHold, cardUnconfirmed: o.cardUnconfirmed, open: 6 });
    // today: #11 cod processing 300 counts, #12 card pending does not
    expect(d.periods.today).toMatchObject({ count: 2, revenue: 300 });
    // the 7 days before those: #6 completed (9 days ago), #5 completed (12 days ago)
    expect(d.periods.prevWeek).toMatchObject({ from: addDays(d.today, -13), to: addDays(d.today, -7), count: 2, revenue: 600 });
  });

  it("matches the e2e overview seed at any hour, midnight included", () => {
    for (const iso of ["2026-11-30T21:00:30.000Z", "2026-12-01T09:00:00.000Z", "2026-12-01T20:59:59.000Z"]) {
      const at = Date.parse(iso);
      const seeded = toRows([...(overviewSeedRecords(at) as OrderLogRecord[])].reverse());
      const d = buildOverview(seeded, new Date(at));
      expect(d.periods.today).toMatchObject({ count: 2, revenue: 300 });
      expect(d.periods.week).toMatchObject({ count: 3, revenue: 300 });
      expect(d.periods.month).toMatchObject({ count: 4, revenue: 800 });
      expect(d.latest.map((o) => o.number)).toEqual(["7004", "7003", "7002", "7001"]);
      expect(d.latest.find((o) => o.number === "7003")?.attention).toBe(true);
    }
  });

  it("draws one bar per day ending today, and the bars add up to the week", () => {
    const today = istanbulDay(now.toISOString());
    const bars = dailyBars(rows, today);
    expect(bars).toHaveLength(7);
    expect(bars.at(-1)).toEqual({ day: today, count: 2, revenue: 300 });
    expect(bars[0].day).toBe(addDays(today, -6));
    const week = buildOverview(rows, now).periods.week;
    expect(bars.reduce((s, b) => s + b.count, 0)).toBe(week.count);
    expect(bars.reduce((s, b) => s + b.revenue, 0)).toBe(week.revenue);
  });

  it("picks the next job oldest first: shipping, then a transfer, then an unconfirmed card payment", () => {
    const n = nextTask(rows, now)!;
    expect(n).toMatchObject({ kind: "ship", queue: 3, waitingDays: 45 });
    expect(n.order.id).toBe("2");
    const noShipLog = log.filter((r) => r.status !== "processing");
    expect(nextTask(toRows(noShipLog, storeSays(noShipLog)), now)).toMatchObject({ kind: "transfer", queue: 2, order: { id: "4" } });
    expect(nextTask(toRows([log[0]], storeSays([log[0]])), now)).toMatchObject({ kind: "card", queue: 1, waitingDays: 0 });
    expect(nextTask(toRows([log[4], log[5]], storeSays([log[4], log[5]])), now)).toBeUndefined();
  });

  it("only a havale on hold is a transfer to wait for; a card order the payment provider holds is checked as a card", () => {
    const held = [rec("21", { createdAt: ago(2), status: "on-hold", payment: "card" })];
    expect(nextTask(toRows(held, storeSays(held)), now)).toMatchObject({ kind: "card", order: { id: "21" } });
  });

  it("never takes a logged status for today's: without the store no next task, no open count, no mix, no old board cards", () => {
    // #2 was logged "Hazırlanıyor" 45 days ago and has surely shipped since: the log cannot say.
    expect(nextTask(logRows, now)).toBeUndefined();
    const d = buildOverview(logRows, now);
    expect(d.tasks.open).toBe(0);
    expect(d.mix).toEqual({ completed: 0, active: 0, waiting: 0, closed: 0, total: 0 });
    // the to-do figures stay as the order list counts them (with its "sipariş anındaki kayıttan" note)
    expect(d.tasks).toMatchObject({ toShip: overview(logRows, now).toShip, onHold: overview(logRows, now).onHold });
    const ids = boardOrders(logRows, now).map((o) => o.id);
    expect(ids).not.toContain("2");
    expect(ids).toContain("4"); // 20 days old: within the 30 days the board always shows
  });

  it("splits the last 30 days by status for the gauge; cancelled and refunded stay out of it", () => {
    const d = buildOverview(rows, now);
    // #11, #10, #9 and #4 (on-hold, 20 days old) are active; #12 waits for its payment; #7 is cancelled
    expect(d.mix).toEqual({ completed: 3, active: 4, waiting: 1, closed: 1, total: 8 });
    expect(statusMix([])).toEqual({ completed: 0, active: 0, waiting: 0, closed: 0, total: 0 });
  });

  it("puts every status in a board column (custom ones wait in Beklemede) and shows old orders only while open", () => {
    expect(["pending", "on-hold", "processing", "completed", "cancelled", "refunded", "failed", "kargoda"].map(boardColumn)).toEqual([
      "pending",
      "on-hold",
      "processing",
      "completed",
      "closed",
      "closed",
      "closed",
      "on-hold",
    ]);
    const ids = boardOrders(rows, now).map((o) => o.id);
    expect(ids).toContain("2"); // processing, 45 days old
    expect(ids).not.toContain("3"); // completed 40 days ago
    expect(ids).not.toContain("1"); // refunded 60 days ago
    expect(ids).toContain("7"); // cancelled 6 days ago
  });

  it("a dashboard order carries no address, phone or e-mail", () => {
    const o = toDashOrder(rows[0]);
    expect(Object.keys(o).sort()).toEqual(["attention", "city", "createdAt", "customer", "day", "from", "id", "lines", "number", "paid", "payment", "status", "total"]);
    expect(JSON.stringify(o)).not.toMatch(/0532|example\.com|Bir Sok/);
  });

  it("sums dashboard orders by the list's revenue rule", () => {
    expect(dashRevenue(rows.map(toDashOrder))).toBe(totals(rows).revenue);
    const live = toRows(log, new Map([["12", { status: "processing", date_paid: "2026-12-02T08:00:00" }]]));
    expect(dashRevenue(live.map(toDashOrder))).toBe(totals(live).revenue);
  });

  it("names packs in Turkish ('3 kartlık paket')", () => {
    const r = rec("x", { lines: [{ sku: "MXC-CR2032-18", name: "Maxycell CR2032 Lityum Düğme Pil · 3 kart (18 adet)", cards: 3, pieces: 18, qty: 2, unitPrice: 190 }] });
    expect(shortLines(r)).toBe("CR2032 Lityum Düğme Pil ×2 (3 kartlık paket)");
    const set = rec("y", { lines: [{ sku: "MXC-SET", name: "Maxycell CR2032 + CR2025 + CR2016 Karışık Set · 6'lı", cards: 1, pieces: 6, qty: 1, unitPrice: 90 }] });
    expect(shortLines(set)).toBe("CR2032 + CR2025 + CR2016 Karışık Set ×1 kart");
  });
});

describe("owner notices", () => {
  it("lists only what needs doing, with ids that change when the figure changes", () => {
    const base = { toShip: 0, onHold: 0, cardUnconfirmed: 0, storeLive: true, unmatchedStore: 0, skuIssues: 0 };
    expect(buildNotices(base)).toEqual([]);
    const n = buildNotices({ ...base, toShip: 2, cardUnconfirmed: 1, unmatchedStore: 1 });
    expect(n.map((x) => x.id)).toEqual(["ship:2", "card:1", "bind:1:0"]);
    expect(n[0].href).toBe("/yonetim/siparisler?durum=processing");
    expect(buildNotices({ ...base, toShip: 3 })[0].id).not.toBe(n[0].id);
    expect(buildNotices({ ...base, storeLive: false, unmatchedStore: 4 }).map((x) => x.id)).toEqual(["store:down"]);
    // a new order makes the notice unread again even when the count is back at one already seen
    expect(buildNotices({ ...base, toShip: 3, newest: { ship: "105" } })[0].id).not.toBe(buildNotices({ ...base, toShip: 3, newest: { ship: "101" } })[0].id);
    // a store product with a SKU problem is also an unmatched one: counted once
    expect(buildNotices({ ...base, unmatchedStore: 1, skuIssues: 1 })[0].title).toBe("1 mağaza ürünü bağlanmadı");
  });
});

describe("panel look cookie", () => {
  it("reads only known values and falls back to the defaults", () => {
    expect(parseUi("dark.maxycell")).toEqual({ theme: "dark", accent: "maxycell" });
    expect(parseUi(undefined)).toEqual({ theme: "light", accent: "orman" });
    expect(parseUi("<script>.x")).toEqual({ theme: "light", accent: "orman" });
    expect(uiCookie("dark", "kor")).toBe("mxc_admin_ui=dark.kor; Path=/yonetim; Max-Age=31536000; SameSite=Strict");
  });
});
