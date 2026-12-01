import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { istanbulDay } from "../../src/lib/adminView";

/**
 * The overview (Özet) e2e log: the checkout specs keep adding orders to the main server's log, so a third server
 * (port+2, playwright.config.ts) reads this small log, dated relative to `now`: two orders today (cod processing 300,
 * card pending 450), one bank transfer 3 days ago (on-hold 200) and one completed cod_card order 20 days ago (500).
 *
 * The server reads the log on every request, so the spec re-seeds it right before it looks (the config's seed runs
 * minutes earlier, before the build). The two "today" orders are never dated before the start of `now`'s Istanbul
 * calendar day, so seeding just after midnight cannot push one of them onto yesterday.
 */
export const E2E_OZET_DIR = path.join(os.tmpdir(), "maxycell-e2e-data-ozet");

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Start of the Istanbul calendar day that contains `now` (Türkiye is UTC+3 all year). */
export const istanbulDayStart = (now: number) => Date.parse(`${istanbulDay(new Date(now).toISOString())}T00:00:00+03:00`);

/** The seeded records, oldest first (as the site appends them). */
export function overviewSeedRecords(now = Date.now()) {
  const dayStart = istanbulDayStart(now);
  const card = Math.max(now - 2 * MINUTE, dayStart);
  const cod = Math.max(now - MINUTE, card + 1);
  const order = (n: number, at: number, payment: string, status: string, total: number) => ({
    v: 1 as const, id: String(n), number: String(n), createdAt: new Date(at).toISOString(), mode: "store-api" as const, payment, status,
    totals: { items: total - 120, shipping: 120, fees: 0, total },
    lines: [{ sku: "MXC-CR2032-6", name: "Maxycell CR2032 Lityum Düğme Pil", cards: 1, pieces: 6, qty: 1, unitPrice: total - 120 }],
    customer: { name: `Özet ${n}`, phone: `0555111${n}`, email: `o${n}@example.com` },
    address: { line1: "Deneme Sok. 2", district: "Kadıköy", city: "İstanbul" },
  });
  return [order(7001, now - 20 * DAY, "cod_card", "completed", 500), order(7002, now - 3 * DAY, "bacs", "on-hold", 200), order(7003, card, "card", "pending", 450), order(7004, cod, "cod", "processing", 300)];
}

/** Writes the log (atomically: the server may be reading it). `fresh` empties the directory first. */
export function seedOverviewLog(now = Date.now(), fresh = false) {
  if (fresh) rmSync(E2E_OZET_DIR, { recursive: true, force: true });
  mkdirSync(E2E_OZET_DIR, { recursive: true, mode: 0o700 });
  const file = path.join(E2E_OZET_DIR, "admin-orders.jsonl");
  const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  writeFileSync(tmp, overviewSeedRecords(now).map((r) => JSON.stringify(r)).join("\n") + "\n", { mode: 0o600 });
  renameSync(tmp, file);
}
