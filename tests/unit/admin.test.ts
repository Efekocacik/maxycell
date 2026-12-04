import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtemp, readFile, rename, rm, stat, utimes, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { dummyHash, hashPassword, parseAdminUsers, parseHash, passwordProblem, verifyPassword } from "@/lib/adminPassword";
import { createDeviceToken, createSession, csrfToken, csrfValid, DEVICE_TTL_SECONDS, readDeviceToken, readSession, revokeSession, SESSION_TTL_SECONDS } from "@/lib/adminSession";
import { KNOWN_DEVICE_FUSE, LOGIN_FUSE, LoginGuard, LOCK_MS, loginKeys, MAX_FAILS } from "@/lib/adminLoginGuard";
import { allowedActions, nextRequestId, paymentFromGateway, planAction, trackingUrl, validateActionInput, type ActionInput } from "@/lib/adminActions";
import { addDays, cardPaid, filterRows, istanbulDay, listHref, overview, paginate, parseFilters, paymentUnconfirmed, prefilter, shortLines, statusLabel, statusTone, toRows, totals } from "@/lib/adminView";
import { checkEnv } from "@/lib/envRules";
import { createWooAdminClient, WooAdminError } from "@/lib/wooAdminClient";
import type { OrderLogRecord } from "@/lib/orderLog";
import { overviewSeedRecords } from "../e2e/overviewSeed";

const SECRET = "4c1f9a7e2b8d03e6f5a4c7b9d1e2f30a8b6c5d4e3f2a1b0c9d8e7f6a5b4c3d2e";

describe("owner passwords", () => {
  const hash = hashPassword("Kz8-vq2!mRt7wp");

  it("verifies the right password only, and the stored form is self-describing and env-file safe", async () => {
    expect(hash).toMatch(/^scrypt\.16384\.8\.1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(hash).not.toMatch(/[$#,:=\s"']/);
    expect(await verifyPassword("Kz8-vq2!mRt7wp", hash)).toBe(true);
    expect(await verifyPassword("Kz8-vq2!mRt7wP", hash)).toBe(false);
    expect(await verifyPassword("", hash)).toBe(false);
    expect(await verifyPassword("x".repeat(500), hash)).toBe(false);
  });

  it("salts every hash and never accepts a malformed or too cheap one", async () => {
    expect(hashPassword("Kz8-vq2!mRt7wp")).not.toBe(hash);
    expect(parseHash("scrypt.1024.8.1.AAAAAAAAAAAAAAAAAAAAAA.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")).toBeUndefined();
    expect(await verifyPassword("anything", "plain-text-password")).toBe(false);
    expect(await verifyPassword("anything", hash.replace("scrypt.16384", "scrypt.1024"))).toBe(false);
    expect(await verifyPassword("anything", dummyHash())).toBe(false);
  });

  it("checks a password off the event loop: other requests keep being served while scrypt runs", async () => {
    const order: string[] = [];
    const check = verifyPassword("Kz8-vq2!mRt7wp", hash).then((ok) => order.push(`verified:${ok}`));
    await new Promise((r) => setImmediate(r));
    order.push("event loop free");
    await check;
    expect(order).toEqual(["event loop free", "verified:true"]);
  });

  it("the dummy hash for unknown e-mails costs a real check (same parameters) and matches no password", async () => {
    const d = parseHash(dummyHash());
    const real = parseHash(hash);
    expect(d).toMatchObject({ n: real!.n, r: real!.r, p: real!.p });
    expect(d!.key.length).toBe(real!.key.length);
    expect(dummyHash()).toBe(dummyHash());
    expect(await verifyPassword("", dummyHash())).toBe(false);
  });

  it("reads ADMIN_USERS, lower-casing e-mails and skipping broken or duplicate entries", () => {
    const { users, invalid } = parseAdminUsers(` Baba@Example.com:${hash} , broken , x@y.co:nothash, baba@example.com:${hash}`);
    expect(users).toEqual([{ email: "baba@example.com", hash }]);
    expect(invalid).toHaveLength(3);
    expect(parseAdminUsers(undefined).users).toEqual([]);
  });

  it("refuses short, repetitive or e-mail-like passwords", () => {
    expect(passwordProblem("kısa")).toBeTruthy();
    expect(passwordProblem("aaaaaaaaaaaa")).toBeTruthy();
    expect(passwordProblem("mehmet-2026-guvenli", "mehmet@example.com")).toBeTruthy();
    expect(passwordProblem("Kz8-vq2!mRt7wp", "baba@example.com")).toBeUndefined();
  });
});

describe("owner sessions and CSRF", () => {
  const user = { email: "baba@example.com", hash: hashPassword("Kz8-vq2!mRt7wp") };
  const users = [user];

  it("round-trips, expires after 12 hours and rejects a tampered or foreign token", () => {
    const now = Date.now();
    const { token } = createSession(user, SECRET, now);
    expect(readSession(token, SECRET, users, now + 1000)?.email).toBe("baba@example.com");
    expect(readSession(token, SECRET, users, now + (SESSION_TTL_SECONDS - 5) * 1000)).toBeDefined();
    expect(readSession(token, SECRET, users, now + (SESSION_TTL_SECONDS + 5) * 1000)).toBeUndefined();
    expect(readSession(token, "another-secret-another-secret-another-secret", users, now)).toBeUndefined();
    const [body, tag] = token.split(".");
    const forged = Buffer.from(Buffer.from(body, "base64url").toString().replace("baba@", "evil@")).toString("base64url");
    expect(readSession(`${forged}.${tag}`, SECRET, users, now)).toBeUndefined();
    expect(readSession(undefined, SECRET, users, now)).toBeUndefined();
  });

  it("ends when the user is removed or the password changes, and on logout", () => {
    const { token, session } = createSession(user, SECRET);
    expect(readSession(token, SECRET, [])).toBeUndefined();
    expect(readSession(token, SECRET, [{ ...user, hash: hashPassword("another-Pass-99") }])).toBeUndefined();
    expect(readSession(token, SECRET, users)).toBeDefined();
    revokeSession(session);
    expect(readSession(token, SECRET, users)).toBeUndefined();
  });

  it("known-device tokens: only for their own e-mail and current password, 180 days, never a session (nor the other way round)", () => {
    const now = Date.now();
    const token = createDeviceToken(user, SECRET, now);
    const id = readDeviceToken(token, SECRET, users, "baba@example.com", now + 1000);
    expect(id).toMatch(/^[A-Za-z0-9_-]{16}$/);
    expect(readDeviceToken(createDeviceToken(user, SECRET, now), SECRET, users, "baba@example.com", now)).not.toBe(id);
    expect(readDeviceToken(token, SECRET, users, "baba@example.com", now + (DEVICE_TTL_SECONDS - 5) * 1000)).toBe(id);
    expect(readDeviceToken(token, SECRET, users, "baba@example.com", now + (DEVICE_TTL_SECONDS + 5) * 1000)).toBeUndefined();
    expect(readDeviceToken(token, SECRET, users, "other@example.com", now)).toBeUndefined();
    expect(readDeviceToken(token, SECRET, [{ ...user, hash: hashPassword("another-Pass-99") }], "baba@example.com", now)).toBeUndefined();
    expect(readDeviceToken(token, SECRET, [], "baba@example.com", now)).toBeUndefined();
    expect(readDeviceToken(token, "another-secret-another-secret-another-secret", users, "baba@example.com", now)).toBeUndefined();
    expect(readDeviceToken(undefined, SECRET, users, "baba@example.com", now)).toBeUndefined();
    // same secret, different purpose: neither token is accepted as the other
    expect(readSession(token, SECRET, users, now)).toBeUndefined();
    expect(readDeviceToken(createSession(user, SECRET, now).token, SECRET, users, "baba@example.com", now)).toBeUndefined();
  });

  it("CSRF tokens belong to one session", () => {
    const a = createSession(user, SECRET).session;
    const b = createSession(user, SECRET).session;
    expect(csrfValid(a, SECRET, csrfToken(a, SECRET))).toBe(true);
    expect(csrfValid(a, SECRET, csrfToken(b, SECRET))).toBe(false);
    expect(csrfValid(a, SECRET, null)).toBe(false);
    expect(csrfValid(a, SECRET, "")).toBe(false);
  });
});

describe("login throttling", () => {
  it(`locks an e-mail after ${MAX_FAILS} failures from any address, for 15 minutes`, () => {
    const g = new LoginGuard();
    const t0 = 1_000_000_000;
    for (let i = 0; i < MAX_FAILS; i++) {
      expect(g.check(loginKeys(`10.0.0.${i}`, "baba@example.com"), t0 + i)).toBe(0);
      g.fail(loginKeys(`10.0.0.${i}`, "baba@example.com"), t0 + i);
    }
    expect(g.check(loginKeys("10.9.9.9", "baba@example.com"), t0 + 10)).toBeGreaterThan(0);
    expect(g.check(loginKeys("10.9.9.9", "other@example.com"), t0 + 10)).toBe(0);
    expect(g.check(loginKeys("10.9.9.9", "baba@example.com"), t0 + MAX_FAILS + LOCK_MS)).toBe(0);
  });

  it("a flood of failures with made-up e-mails cannot evict the owner account's lock", () => {
    const owner = "email:baba@example.com";
    const g = new LoginGuard(undefined, undefined, undefined, { maxKeys: 50, keep: (k) => k === owner });
    const t0 = 5_000_000;
    for (let i = 0; i < MAX_FAILS; i++) g.fail(loginKeys(`10.0.0.${i}`, "baba@example.com"), t0 + i);
    expect(g.lockedFor(owner, t0 + 10)).toBeGreaterThan(0);
    for (let i = 0; i < 500; i++) g.fail(loginKeys(`ua:${i}`, `rnd${i}@example.com`), t0 + 20 + i);
    expect(g.lockedFor(owner, t0 + 600)).toBeGreaterThan(0);
    // other keys are still capped (the owner's key is the only one kept beyond the limit)
    expect(g.lockedFor("email:rnd0@example.com", t0 + 600)).toBe(0);
    // without `keep` the same flood wipes it: the bug this guards against
    const plain = new LoginGuard(undefined, undefined, undefined, { maxKeys: 50 });
    for (let i = 0; i < MAX_FAILS; i++) plain.fail(loginKeys(`10.0.0.${i}`, "baba@example.com"), t0 + i);
    for (let i = 0; i < 500; i++) plain.fail(loginKeys(`ua:${i}`, `rnd${i}@example.com`), t0 + 20 + i);
    expect(plain.lockedFor(owner, t0 + 600)).toBe(0);
  });

  it("a known device is counted on its own key instead of the e-mail's", () => {
    expect(loginKeys("10.0.0.1", "baba@example.com")).toEqual(["ip:10.0.0.1", "email:baba@example.com"]);
    expect(loginKeys("10.0.0.1", "baba@example.com", "dev123")).toEqual(["device:dev123"]);
    const g = new LoginGuard();
    for (let i = 0; i < MAX_FAILS; i++) g.fail(loginKeys(`10.0.0.${i}`, "baba@example.com"), 1000 + i);
    expect(g.check(loginKeys("10.9.9.9", "baba@example.com"), 2000)).toBeGreaterThan(0);
    expect(g.check(loginKeys("10.9.9.9", "baba@example.com", "dev123"), 2000)).toBe(0);
  });

  it("locks an address that tries many e-mails, and a success clears only the e-mail", () => {
    const g = new LoginGuard();
    for (let i = 0; i < MAX_FAILS; i++) g.fail(loginKeys("10.1.1.1", `u${i}@example.com`), 1000 + i);
    expect(g.check(loginKeys("10.1.1.1", "new@example.com"), 2000)).toBeGreaterThan(0);
    g.succeed("email:u0@example.com");
    expect(g.check(loginKeys("10.1.1.1", "u0@example.com"), 2000)).toBeGreaterThan(0);
  });

  it(`charges an attempt before its password check: overlapping attempts on one e-mail get ${MAX_FAILS} checks in all`, () => {
    const t0 = 7_000_000;
    const g = new LoginGuard();
    // ten requests reach the lock check before any of their (async) password checks has finished
    const waits = Array.from({ length: 10 }, (_, i) => g.charge(loginKeys(`10.0.0.${i}`, "baba@example.com"), t0));
    expect(waits.slice(0, MAX_FAILS)).toEqual(Array(MAX_FAILS).fill(0));
    expect(waits.slice(MAX_FAILS).every((w) => w > 0)).toBe(true);
    // a refused attempt was not charged: the addresses behind it are clean
    expect(g.check([`ip:10.0.0.9`], t0)).toBe(0);
    // checking first and counting the failure only once the check is over (the old order) let every one through
    const late = new LoginGuard();
    expect(Array.from({ length: 10 }, (_, i) => late.check(loginKeys(`10.0.0.${i}`, "baba@example.com"), t0)).filter((w) => w === 0)).toHaveLength(10);
  });

  it("a refund takes back exactly that attempt's charge, nothing else", () => {
    const t0 = 9_000_000;
    const g = new LoginGuard();
    for (let i = 0; i < MAX_FAILS - 1; i++) g.fail(loginKeys("10.2.2.2", `u${i}@example.com`), t0 + i);
    const [address, account] = loginKeys("10.2.2.2", "baba@example.com");
    expect(g.charge([address, account], t0 + 10)).toBe(0);
    // while the password check runs, the address has no guess left
    expect(g.check([address], t0 + 11)).toBeGreaterThan(0);
    // right password: the account starts over, the address gets this one charge back and keeps the other four
    g.succeed(account);
    g.refund([address], t0 + 10);
    expect(g.check([address, account], t0 + 12)).toBe(0);
    g.refund([address], t0 + 10);
    g.fail([address], t0 + 13);
    expect(g.check([address], t0 + 14)).toBeGreaterThan(0);
  });
});

describe("environment rules for the owner screen", () => {
  const base = { WOO_URL: "https://shop.example", ORDER_COOKIE_SECRET: SECRET.split("").reverse().join("") };
  const users = `baba@example.com:${hashPassword("Kz8-vq2!mRt7wp")}`;
  const keys = (e: Record<string, string>) => checkEnv({ ...base, ...e }, { production: false }).filter((i) => i.level === "error").map((i) => i.key);

  it("needs a session secret next to ADMIN_USERS, of its own", () => {
    expect(keys({ ADMIN_USERS: users })).toContain("ADMIN_SESSION_SECRET");
    expect(keys({ ADMIN_USERS: users, ADMIN_SESSION_SECRET: SECRET })).not.toContain("ADMIN_SESSION_SECRET");
    expect(keys({ ADMIN_USERS: users, ADMIN_SESSION_SECRET: base.ORDER_COOKIE_SECRET })).toContain("ADMIN_SESSION_SECRET");
    expect(keys({ ADMIN_USERS: users, ADMIN_SESSION_SECRET: SECRET, HEALTH_TOKEN: SECRET })).toContain("ADMIN_SESSION_SECRET");
    expect(keys({ ADMIN_USERS: users, ADMIN_SESSION_SECRET: "short" })).toContain("ADMIN_SESSION_SECRET");
  });

  it("flags a broken ADMIN_USERS line and a half-entered store key", () => {
    expect(keys({ ADMIN_USERS: "baba@example.com:sifre123", ADMIN_SESSION_SECRET: SECRET })).toContain("ADMIN_USERS");
    expect(keys({ WOO_ADMIN_KEY: "ck_x" })).toContain("WOO_ADMIN_KEY");
    expect(keys({ WOO_ADMIN_WRITE: "evet" })).toContain("WOO_ADMIN_WRITE");
  });
});

describe("admin store keys never touch checkout", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("orderMode stays store-api and wooConfigured stays false when only WOO_ADMIN_* are set", async () => {
    vi.stubEnv("WOO_URL", "https://shop.example");
    vi.stubEnv("WOO_CONSUMER_KEY", "");
    vi.stubEnv("WOO_CONSUMER_SECRET", "");
    vi.stubEnv("WOO_ADMIN_KEY", "ck_admin_only");
    vi.stubEnv("WOO_ADMIN_SECRET", "cs_admin_only");
    vi.stubEnv("WOO_ADMIN_WRITE", "1");
    vi.resetModules();
    const { orderMode } = await import("@/lib/orders");
    const woo = await import("@/lib/woocommerce");
    const { env } = await import("@/lib/env");
    expect(orderMode()).toBe("store-api");
    expect(woo.wooConfigured).toBe(false);
    expect(env.wooKey).toBeUndefined();
    expect(env.wooSecret).toBeUndefined();
    const { cardMode } = await import("@/lib/iyzico");
    expect(cardMode()).not.toBe("iyzico");
  });
});

// ── order log ────────────────────────────────────────────────────────────────

const rec = (over: Partial<OrderLogRecord> = {}): OrderLogRecord => ({
  v: 1,
  id: "41250",
  number: "41250",
  createdAt: new Date().toISOString(),
  mode: "store-api",
  payment: "cod",
  status: "processing",
  totals: { items: 180, shipping: 120, fees: 0, total: 300 },
  lines: [{ sku: "MXC-CR2032-6", name: "Maxycell CR2032 Lityum Düğme Pil", cards: 1, pieces: 6, qty: 2, unitPrice: 90 }],
  customer: { name: "Ayşe Yılmaz", phone: "05321234567", email: "ayse@example.com" },
  address: { line1: "Bir Sok. 1", district: "Çankaya", city: "Ankara" },
  ...over,
});

describe("order log", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "mxc-log-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("appends one line per order with file mode 0600 and reads them back", async () => {
    const { appendOrderLog, readOrderLog, ORDER_LOG_FILE } = await import("@/lib/orderLog");
    await appendOrderLog(rec({ id: "1", number: "1" }), dir);
    await appendOrderLog(rec({ id: "2", number: "2" }), dir);
    const file = path.join(dir, ORDER_LOG_FILE);
    expect((await stat(file)).mode & 0o777).toBe(0o600);
    expect((await readOrderLog(dir)).map((r) => r.id)).toEqual(["1", "2"]);
    expect(await readFile(file, "utf8")).not.toMatch(/orderKey|wc_order_/);
  });

  it("drops records older than 365 days on write and skips broken lines", async () => {
    const { appendOrderLog, pruneOrderLog, readOrderLog, resetPruneClock, ORDER_LOG_FILE } = await import("@/lib/orderLog");
    const file = path.join(dir, ORDER_LOG_FILE);
    const old = rec({ id: "old", createdAt: new Date(Date.now() - 400 * 86_400_000).toISOString() });
    await writeFile(file, JSON.stringify(old) + "\n{broken\n" + JSON.stringify(rec({ id: "kept" })) + "\n", { mode: 0o644 });
    expect((await readOrderLog(dir)).map((r) => r.id)).toEqual(["kept"]);
    resetPruneClock();
    await appendOrderLog(rec({ id: "new" }), dir);
    const text = await readFile(file, "utf8");
    expect(text).not.toContain('"old"');
    expect(text).not.toContain("{broken");
    expect((await readOrderLog(dir)).map((r) => r.id)).toEqual(["kept", "new"]);
    expect((await stat(file)).mode & 0o777).toBe(0o600);
    expect(await pruneOrderLog(dir)).toBe(0);
  });

  it("waits for another process's lock (a prune in progress) instead of appending under it, and breaks a stale lock", async () => {
    const { appendOrderLog, readOrderLog, ORDER_LOG_FILE, LOCK_STALE_MS } = await import("@/lib/orderLog");
    const file = path.join(dir, ORDER_LOG_FILE);
    const lock = `${file}.lock`;
    await writeFile(file, JSON.stringify(rec({ id: "a" })) + "\n", { mode: 0o600 });
    // another process holds the lock: it has read the file and is about to rename its pruned copy over it
    await writeFile(lock, "99999");
    let finished = false;
    const pending = appendOrderLog(rec({ id: "b" }), dir).then(() => (finished = true));
    await new Promise((r) => setTimeout(r, 150));
    expect(finished).toBe(false);
    expect(await readFile(file, "utf8")).not.toContain('"b"');
    // ...its rename lands (with the snapshot it read), then it releases the lock
    await writeFile(`${file}.other.tmp`, JSON.stringify(rec({ id: "a" })) + "\n");
    await rename(`${file}.other.tmp`, file);
    await rm(lock);
    await pending;
    expect((await readOrderLog(dir)).map((r) => r.id)).toEqual(["a", "b"]);
    await expect(stat(lock)).rejects.toThrow();
    // a lock left by a crashed process is broken after LOCK_STALE_MS
    await writeFile(lock, "1");
    const old = new Date(Date.now() - LOCK_STALE_MS - 5_000);
    await utimes(lock, old, old);
    await appendOrderLog(rec({ id: "c" }), dir);
    expect((await readOrderLog(dir)).map((r) => r.id)).toEqual(["a", "b", "c"]);
  });

  it("a full log prunes expired records first and takes orders again instead of staying blocked", async () => {
    const { appendOrderLog, readOrderLog, setOrderLogLimit, ORDER_LOG_FILE } = await import("@/lib/orderLog");
    const file = path.join(dir, ORDER_LOG_FILE);
    const expired = Array.from({ length: 20 }, (_, i) => JSON.stringify(rec({ id: `flood${i}`, createdAt: new Date(Date.now() - 400 * 86_400_000).toISOString() }))).join("\n") + "\n";
    await writeFile(file, expired, { mode: 0o600 });
    setOrderLogLimit(2_000);
    try {
      expect((await stat(file)).size).toBeGreaterThan(2_000);
      await appendOrderLog(rec({ id: "real" }), dir);
      expect((await readOrderLog(dir)).map((r) => r.id)).toEqual(["real"]);
      expect(await readFile(file, "utf8")).not.toContain("flood");
      // still full of fresh records: refused (and the caller only logs it)
      await writeFile(file, Array.from({ length: 20 }, (_, i) => JSON.stringify(rec({ id: `fresh${i}` }))).join("\n") + "\n");
      await expect(appendOrderLog(rec({ id: "late" }), dir)).rejects.toThrow(/full/);
    } finally {
      setOrderLogLimit();
    }
  });

  it("builds the record without the order key and with cards / pieces per line", async () => {
    const { orderRecordFrom } = await import("@/lib/orderLog");
    const order = { id: "77", number: "77", status: "pending", total: 300, shipping: 120, fees: 0, payment: "card", createdAt: "2026-11-30T10:00:00.000Z", source: "store-api", orderKey: "wc_order_SECRET", redirectUrl: "https://x", lines: [], customer: {}, address: {} } as never;
    const product = { sku: "MXC-CR2032-6-2K", name: "CR2032 2 kart", price: 90, cards: 2, packSize: 12 } as never;
    const payload = { customer: { firstName: "Ada", lastName: "Kaya", email: "ada@example.com", phone: "05551112233" }, address: { line1: "Sok 1", district: "Çankaya", city: "Ankara", postcode: "", note: "Kapıya bırakın" }, payment: "card", lines: [] } as never;
    const r = orderRecordFrom(order, [{ product, quantity: 2 }], payload);
    expect(JSON.stringify(r)).not.toContain("wc_order_SECRET");
    expect(r.lines[0]).toMatchObject({ cards: 2, pieces: 12, qty: 2, unitPrice: 90 });
    expect(r.totals).toEqual({ items: 180, shipping: 120, fees: 0, total: 300 });
    expect(r.customer.name).toBe("Ada Kaya");
    expect(r.address.note).toBe("Kapıya bırakın");
  });

  it("a write failure is logged and never thrown at the checkout", async () => {
    vi.stubEnv("DATA_DIR", "/dev/null/not-a-dir");
    vi.resetModules();
    const { scheduleOrderLog } = await import("@/lib/orderLog");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => scheduleOrderLog(() => rec({ id: "9" }))).not.toThrow();
    await vi.waitFor(() => expect(spy).toHaveBeenCalledWith("[order-log] could not record order", "9", expect.any(String)));
    expect(JSON.stringify(spy.mock.calls)).not.toContain("Ayşe");
    spy.mockRestore();
    vi.unstubAllEnvs();
    vi.resetModules();
  });
});

// ── actions ──────────────────────────────────────────────────────────────────

describe("action state machine", () => {
  const input = (over: Partial<ActionInput>): ActionInput => ({ action: "prepare", orderId: "41250", expectedStatus: "pending", requestId: "req-12345678", ...over });

  it("offers only the buttons that fit the status and payment", () => {
    expect(allowedActions("pending", "cod")).toEqual(["prepare", "cancel"]);
    expect(allowedActions("pending", "card")).toEqual(["cancel"]);
    expect(allowedActions("on-hold", "bacs")).toEqual(["bacs_paid", "cancel"]);
    expect(allowedActions("on-hold", "card")).toEqual(["cancel"]);
    expect(allowedActions("processing", "card")).toEqual(["shipped", "cancel"]);
    expect(allowedActions("completed", "cod")).toEqual([]);
    expect(allowedActions("refunded", "card")).toEqual([]);
    expect(allowedActions("kargoda", "cod")).toEqual([]);
  });

  it("refuses when the order changed since the page was loaded", () => {
    const r = planAction(input({ expectedStatus: "pending" }), { status: "processing", payment: "cod" }, "baba@example.com");
    expect(r).toMatchObject({ ok: false, code: "stale" });
  });

  it("refuses an action that does not fit, even with a matching status", () => {
    expect(planAction(input({ action: "bacs_paid", expectedStatus: "on-hold" }), { status: "on-hold", payment: "card" }, "x")).toMatchObject({ ok: false, code: "not_allowed" });
    expect(planAction(input({ action: "prepare", expectedStatus: "pending" }), { status: "pending", payment: "card" }, "x")).toMatchObject({ ok: false, code: "not_allowed" });
  });

  it("shipping needs carrier and tracking number and writes a customer note with the link", () => {
    expect(validateActionInput({ action: "shipped", orderId: "1", expectedStatus: "processing", requestId: "req-12345678" })).toMatchObject({ ok: false });
    expect(validateActionInput({ action: "shipped", orderId: "1", expectedStatus: "processing", requestId: "req-12345678", carrier: "diger", tracking: "ABC12345" })).toMatchObject({ ok: false });
    const v = validateActionInput({ action: "shipped", orderId: "1", expectedStatus: "processing", requestId: "req-12345678", carrier: "aras", tracking: " 1234 5678 90 " });
    expect(v.ok).toBe(true);
    const i = (v as { input: ActionInput }).input;
    expect(i.tracking).toBe("1234567890");
    const r = planAction(i, { status: "processing", payment: "cod" }, "baba@example.com");
    expect(r.ok && r.plan.targetStatus).toBe("completed");
    expect(r.ok && r.plan.customerNote).toContain("Aras Kargo");
    expect(r.ok && r.plan.customerNote).toContain(trackingUrl(i)!);
    expect(r.ok && r.plan.privateNote).toMatch(/^\[Maxycell yönetim\] baba@example\.com: Kargoya verildi/);
  });

  it("cancel needs a reason and only changes the status", () => {
    expect(validateActionInput({ action: "cancel", orderId: "1", expectedStatus: "processing", requestId: "req-12345678", reason: " " })).toMatchObject({ ok: false });
    const v = validateActionInput({ action: "cancel", orderId: "1", expectedStatus: "processing", requestId: "req-12345678", reason: "Müşteri <b>vazgeçti</b>" });
    const r = planAction((v as { input: ActionInput }).input, { status: "processing", payment: "card" }, "x");
    expect(r.ok && r.plan).toMatchObject({ targetStatus: "cancelled", customerNote: undefined });
    expect(r.ok && r.plan.privateNote).not.toContain("<b>");
  });

  it("rejects unknown actions, ids and request ids", () => {
    expect(validateActionInput({ action: "refund", orderId: "1", expectedStatus: "processing", requestId: "req-12345678" }).ok).toBe(false);
    expect(validateActionInput({ action: "prepare", orderId: "1;drop", expectedStatus: "pending", requestId: "req-12345678" }).ok).toBe(false);
    expect(validateActionInput({ action: "prepare", orderId: "1", expectedStatus: "pending", requestId: "x" }).ok).toBe(false);
    expect(validateActionInput(null).ok).toBe(false);
  });

  it("maps the store gateway back to the storefront payment", () => {
    expect(paymentFromGateway("bacs")).toBe("bacs");
    expect(paymentFromGateway("cod", "cod_card")).toBe("cod_card");
    expect(paymentFromGateway("cod", "cod")).toBe("cod");
    expect(paymentFromGateway("iyzico", "cod")).toBe("card");
    expect(paymentFromGateway(undefined, "bacs")).toBe("bacs");
  });
});

describe("list view helpers", () => {
  const records = [
    rec({ id: "1", number: "1", payment: "card", status: "pending", customer: { name: "Ayşe Yılmaz", phone: "0532 123 45 67", email: "a@example.com" }, createdAt: "2026-11-29T22:30:00.000Z" }),
    rec({ id: "2", number: "2", payment: "cod", status: "processing", customer: { name: "Mehmet Işık", phone: "05559998877", email: "m@example.com" }, createdAt: "2026-11-28T10:00:00.000Z" }),
    rec({ id: "3", number: "3", payment: "bacs", status: "on-hold", customer: { name: "Can Er", phone: "05441110000", email: "c@example.com" }, totals: { items: 90, shipping: 120, fees: 0, total: 210 }, createdAt: "2026-11-27T10:00:00.000Z" }),
  ];

  it("filters by payment, Istanbul calendar day and search (number, name without accents, phone digits)", () => {
    expect(istanbulDay("2026-11-29T22:30:00.000Z")).toBe("2026-11-30");
    expect(prefilter(records, parseFilters({ odeme: "card" })).map((r) => r.id)).toEqual(["1"]);
    expect(prefilter(records, parseFilters({ from: "2026-11-30" })).map((r) => r.id)).toEqual(["1"]);
    expect(prefilter(records, parseFilters({ to: "2026-11-28" })).map((r) => r.id)).toEqual(["2", "3"]);
    expect(prefilter(records, parseFilters({ q: "#2" })).map((r) => r.id)).toEqual(["2"]);
    expect(prefilter(records, parseFilters({ q: "mehmet isik" })).map((r) => r.id)).toEqual(["2"]);
    expect(prefilter(records, parseFilters({ q: "532 123" })).map((r) => r.id)).toEqual(["1"]);
    expect(parseFilters({ odeme: "bitcoin", durum: "<x>", from: "dün", sayfa: "-4" })).toEqual({ odeme: undefined, durum: undefined, from: undefined, to: undefined, q: undefined, page: 1 });
  });

  it("prefers the live status, knows when a card order was paid, and sums revenue of paid/processing/completed", () => {
    const live = new Map([["1", { status: "processing", date_paid: "2026-11-30T01:00:00" }], ["3", { status: "cancelled" }]]);
    const rows = toRows(records, live);
    expect(rows.map((r) => [r.status, r.from, r.paid])).toEqual([["processing", "store", "paid"], ["processing", "log", undefined], ["cancelled", "store", undefined]]);
    expect(totals(rows)).toEqual({ count: 3, revenue: 600, revenueOrders: 2 });
    expect(filterRows(rows, parseFilters({ durum: "cancelled" })).map((r) => r.rec.id)).toEqual(["3"]);
    expect(cardPaid({ payment: "card" })).toBe("unknown");
    expect(cardPaid({ payment: "card" }, { status: "pending" })).toBe("waiting");
  });

  it("labels known statuses in Turkish and shows custom ones verbatim; pages of 25; short product line", () => {
    expect(statusLabel("on-hold")).toBe("Beklemede");
    expect(statusLabel("kargoya-verildi")).toBe("kargoya-verildi");
    const p = paginate(Array.from({ length: 60 }, (_, i) => i), 3);
    expect(p).toMatchObject({ page: 3, pages: 3 });
    expect(p.items).toHaveLength(10);
    expect(shortLines(records[0])).toBe("CR2032 Lityum Düğme Pil ×2 kart");
  });
});

// ── WooCommerce admin client against a fake REST server ─────────────────────

interface FakeOrder {
  id: number;
  status: string;
  payment_method: string;
  date_paid: string | null;
  notes: { id: number; note: string; customer_note: boolean; date_created: string }[];
}
const store = new Map<number, FakeOrder>();
const writes: string[] = [];
/** The next N status changes fail with a 500 (store hiccup). */
const fake = { failPuts: 0 };
/** What GET /orders?after=… (the backfill) answers, 100 per page. */
let importOrders: Record<string, unknown>[] = [];
let server: http.Server;
let storeUrl = "";

beforeAll(async () => {
  server = http.createServer(async (req, res) => {
    const auth = Buffer.from((req.headers.authorization ?? "").replace(/^Basic /, ""), "base64").toString();
    const [key] = auth.split(":");
    const send = (code: number, body: unknown) => {
      res.writeHead(code, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (!["ck_read", "ck_rw", "ck_ro403"].includes(key)) return send(401, { code: "woocommerce_rest_cannot_view" });
    const url = new URL(req.url!, "http://x");
    let body = "";
    for await (const c of req) body += c;
    const write = req.method !== "GET";
    if (write && key === "ck_ro403") return send(403, { code: "woocommerce_rest_cannot_edit" });
    if (write && key !== "ck_rw") return send(401, { code: "woocommerce_rest_authentication_error", message: "The API key provided does not have write permissions." });
    const view = (o: FakeOrder) => ({ id: o.id, number: String(o.id), status: o.status, payment_method: o.payment_method, date_paid: o.date_paid, total: "300.00" });
    const m = url.pathname.match(/^\/wp-json\/wc\/v3\/orders\/(\d+)(\/notes)?$/);
    if (url.pathname === "/wp-json/wc/v3/orders" && url.searchParams.has("after")) {
      const page = Number(url.searchParams.get("page") ?? "1");
      return send(200, importOrders.filter((o) => String(o.date_created_gmt) > url.searchParams.get("after")!).slice((page - 1) * 100, page * 100));
    }
    if (url.pathname === "/wp-json/wc/v3/orders") {
      const ids = (url.searchParams.get("include") ?? "").split(",").filter(Boolean).map(Number);
      return send(200, [...store.values()].filter((o) => !ids.length || ids.includes(o.id)).map(view));
    }
    if (!m || !store.has(Number(m[1]))) return send(404, { code: "woocommerce_rest_shop_order_invalid_id" });
    const o = store.get(Number(m[1]))!;
    if (m[2]) {
      if (req.method === "POST") {
        const b = JSON.parse(body);
        const note = { id: o.notes.length + 1, note: b.note, customer_note: b.customer_note, date_created: "2026-11-30T12:00:00" };
        o.notes.push(note);
        writes.push(`note:${o.id}:${b.customer_note ? "customer" : "private"}`);
        return send(201, note);
      }
      return send(200, o.notes);
    }
    if (req.method === "PUT") {
      if (fake.failPuts > 0) {
        fake.failPuts--;
        return send(500, { code: "internal_server_error" });
      }
      const b = JSON.parse(body);
      o.status = b.status;
      writes.push(`status:${o.id}:${b.status}`);
    }
    return send(200, view(o));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  storeUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

const seed = () => {
  store.clear();
  writes.length = 0;
  fake.failPuts = 0;
  store.set(101, { id: 101, status: "processing", payment_method: "cod", date_paid: null, notes: [] });
  store.set(102, { id: 102, status: "on-hold", payment_method: "bacs", date_paid: null, notes: [] });
  store.set(103, { id: 103, status: "pending", payment_method: "iyzico", date_paid: null, notes: [] });
};

describe("owner overview (Özet)", () => {
  // 1 Dec 2026, 10:00 in Istanbul (UTC+3).
  const now = new Date("2026-12-01T07:00:00.000Z");
  const t = (total: number) => ({ items: total - 120, shipping: 120, fees: 0, total });
  const log = [
    // newest first, as orderRecords returns them
    rec({ id: "9", payment: "cod", status: "processing", totals: t(300), createdAt: "2026-12-01T06:00:00.000Z" }),
    rec({ id: "8", payment: "card", status: "pending", totals: t(450), createdAt: "2026-11-30T21:30:00.000Z" }), // 00:30 on 1 Dec in Istanbul
    rec({ id: "7", payment: "bacs", status: "on-hold", totals: t(200), createdAt: "2026-11-30T20:00:00.000Z" }), // 23:00 on 30 Nov
    rec({ id: "6", payment: "cod_card", status: "completed", totals: t(500), createdAt: "2026-11-25T09:00:00.000Z" }), // day 7 (inclusive)
    rec({ id: "5", payment: "cod", status: "cancelled", totals: t(999), createdAt: "2026-11-24T09:00:00.000Z" }), // day 8: month only
    rec({ id: "4", payment: "card", status: "pending", totals: t(260), createdAt: "2026-11-02T09:00:00.000Z" }), // day 30 (inclusive)
    rec({ id: "3", payment: "cod", status: "processing", totals: t(310), createdAt: "2026-11-01T09:00:00.000Z" }), // day 31: outside every period
  ];

  it("counts orders and revenue for today, 7 and 30 Istanbul days, and the to-do figures", () => {
    const o = overview(toRows(log), now);
    expect(o.today).toEqual({ from: "2026-12-01", to: "2026-12-01", count: 2, revenue: 300 });
    expect(o.week).toEqual({ from: "2026-11-25", to: "2026-12-01", count: 4, revenue: 800 });
    expect(o.month).toEqual({ from: "2026-11-02", to: "2026-12-01", count: 6, revenue: 800 });
    // without a store key both card orders are unconfirmed; one bank transfer waits; two orders are to ship
    expect(o.cardUnconfirmed).toBe(2);
    expect(o.onHold).toBe(1);
    expect(o.toShip).toBe(2);
    expect(o.latest.map((r) => r.rec.id)).toEqual(["9", "8", "7", "6", "5"]);
  });

  it("the e2e overview seed keeps both 'today' orders on the Istanbul day it is seeded, even right after midnight", () => {
    // 00:00:30 and 00:01:30 Istanbul (minus 1–2 minutes would be yesterday), noon, and 23:59:59
    for (const iso of ["2026-11-30T21:00:30.000Z", "2026-11-30T21:01:30.000Z", "2026-12-01T09:00:00.000Z", "2026-12-01T20:59:59.000Z"]) {
      const at = Date.parse(iso);
      const records = overviewSeedRecords(at) as OrderLogRecord[];
      for (const r of records) expect(Date.parse(r.createdAt)).toBeLessThanOrEqual(at + 1);
      const o = overview(toRows([...records].reverse()), new Date(at));
      expect(o.today).toMatchObject({ count: 2, revenue: 300 });
      expect(o.week).toMatchObject({ count: 3, revenue: 300 });
      expect(o.month).toMatchObject({ count: 4, revenue: 800 });
      expect(o.latest[0].rec.id).toBe("7004");
    }
  });

  it("uses the live store status: a paid card order is confirmed and counts as revenue", () => {
    const live = new Map([["8", { status: "processing", date_paid: "2026-12-01T00:00:00" }], ["4", { status: "cancelled" }], ["7", { status: "processing" }]]);
    const o = overview(toRows(log, live), now);
    expect(o.cardUnconfirmed).toBe(0);
    expect(o.onHold).toBe(0);
    expect(o.toShip).toBe(4);
    expect(o.today.revenue).toBe(750);
  });

  it("flags only open card orders without a confirmed payment", () => {
    const [row] = toRows([rec({ payment: "card", status: "pending" })]);
    expect(paymentUnconfirmed(row)).toBe(true);
    expect(paymentUnconfirmed({ ...row, status: "cancelled" })).toBe(false);
    expect(paymentUnconfirmed({ ...row, paid: "paid", status: "on-hold" })).toBe(false);
    expect(paymentUnconfirmed(toRows([rec({ payment: "cod", status: "pending" })])[0])).toBe(false);
  });

  it("has a colour for every known status and a distinct one for custom slugs; list links keep the filters", () => {
    expect(["pending", "on-hold", "processing", "completed", "cancelled", "refunded", "failed"].map(statusTone)).toEqual(["pending", "hold", "processing", "completed", "cancelled", "refunded", "failed"]);
    expect(statusTone("kargoya-verildi")).toBe("other");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(listHref({})).toBe("/yonetim/siparisler");
    expect(listHref({ durum: "on-hold", from: "2026-11-25" }, 2)).toBe("/yonetim/siparisler?durum=on-hold&from=2026-11-25&sayfa=2");
  });
});

describe("WooCommerce admin client", () => {
  beforeEach(seed);

  it("reads orders and notes, and tells a read-only key from a broken one", async () => {
    const ro = createWooAdminClient({ url: storeUrl, key: "ck_read", secret: "cs_x" });
    expect((await ro.getOrder("101")).status).toBe("processing");
    expect((await ro.listOrders(["101", "103", "x"])).map((o) => o.id).sort()).toEqual([101, 103]);
    const err = await ro.setStatus("101", "completed").catch((e) => e);
    expect(err).toBeInstanceOf(WooAdminError);
    expect((err as WooAdminError).denied).toBe(true);
    const bad = createWooAdminClient({ url: storeUrl, key: "ck_revoked", secret: "cs_x" });
    expect(((await bad.probe().catch((e) => e)) as WooAdminError).status).toBe(401);
    expect(store.get(101)!.status).toBe("processing");
  });

  it("never sends keys over plain http to a remote host, and refuses odd ids", async () => {
    expect(() => createWooAdminClient({ url: "http://shop.example", key: "ck", secret: "cs" })).toThrow(/https/);
    const c = createWooAdminClient({ url: storeUrl, key: "ck_rw", secret: "cs" });
    await expect(c.getOrder("../products")).rejects.toThrow(/invalid order id/);
  });
});

describe("owner actions end to end (fake store, temp DATA_DIR)", () => {
  let dir: string;
  const loadWith = async (key: string, write = "1") => {
    vi.stubEnv("WOO_URL", storeUrl);
    vi.stubEnv("WOO_CONSUMER_KEY", "");
    vi.stubEnv("WOO_CONSUMER_SECRET", "");
    vi.stubEnv("WOO_ADMIN_KEY", key);
    vi.stubEnv("WOO_ADMIN_SECRET", "cs_test");
    vi.stubEnv("WOO_ADMIN_WRITE", write);
    vi.stubEnv("DATA_DIR", dir);
    vi.resetModules();
    const log = await import("@/lib/orderLog");
    for (const [id, payment] of [["101", "cod"], ["102", "bacs"], ["103", "card"]] as const) await log.appendOrderLog(rec({ id, number: id, payment, status: "pending" }), dir);
    return { orders: await import("@/lib/adminOrders"), woo: await import("@/lib/wooAdmin"), orderMode: (await import("@/lib/orders")).orderMode };
  };
  const input = (over: Partial<ActionInput>): ActionInput => ({ action: "shipped", orderId: "101", expectedStatus: "processing", requestId: `r${Math.random().toString(36).slice(2, 12)}`, carrier: "yurtici", tracking: "YK1234567", ...over });

  beforeEach(async () => {
    seed();
    dir = await mkdtemp(path.join(os.tmpdir(), "mxc-act-"));
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.resetModules();
    await rm(dir, { recursive: true, force: true });
  });

  it("ships: customer note first, then completed, then a private note; audit-logged; a repeat does nothing", async () => {
    const { orders, orderMode } = await loadWith("ck_rw");
    expect(orderMode()).toBe("store-api");
    const i = input({});
    const out = await orders.executeAction(i, "baba@example.com");
    expect(out).toMatchObject({ ok: true, newStatus: "completed" });
    expect(writes).toEqual(["note:101:customer", "status:101:completed", "note:101:private"]);
    expect(store.get(101)!.notes[1].note).toBe("[Maxycell yönetim] baba@example.com: Kargoya verildi (Yurtiçi Kargo, takip YK1234567)");
    // the same click again: answered from memory, nothing sent
    expect(await orders.executeAction(i, "baba@example.com")).toEqual(out);
    // a new click from the stale page: refused by the optimistic check
    expect(await orders.executeAction(input({}), "baba@example.com")).toMatchObject({ ok: false, status: 409 });
    expect(writes).toHaveLength(3);
    const audit = await readFile(path.join(dir, "admin-audit.jsonl"), "utf8");
    expect(audit).toContain('"action":"shipped"');
    expect(audit).toContain('"result":"ok"');
    expect(audit).toContain('"result":"refused:409"');
    expect((await stat(path.join(dir, "admin-audit.jsonl"))).mode & 0o777).toBe(0o600);
  });

  it("marks a bank transfer paid only from on-hold, and refuses a status changed elsewhere (e.g. by Sentos)", async () => {
    const { orders } = await loadWith("ck_rw");
    expect(await orders.executeAction(input({ action: "bacs_paid", orderId: "102", expectedStatus: "on-hold" }), "x@example.com")).toMatchObject({ ok: true, newStatus: "processing" });
    store.get(101)!.status = "completed"; // changed on the store since the page was loaded
    expect(await orders.executeAction(input({ action: "cancel", orderId: "101", expectedStatus: "processing", reason: "Müşteri vazgeçti" }), "x@example.com")).toMatchObject({ ok: false, status: 409 });
    expect(store.get(101)!.status).toBe("completed");
  });

  it("a read-only key: the first write gets 401, the key is marked read-only and the buttons go away", async () => {
    const { orders, woo } = await loadWith("ck_read");
    expect(woo.storeCapability().write).toBe(true);
    const out = await orders.executeAction(input({ action: "cancel", orderId: "103", expectedStatus: "pending", reason: "Test iptali" }), "x@example.com");
    expect(out).toMatchObject({ ok: false, status: 403 });
    expect(out.message).toMatch(/okuma/i);
    expect(woo.storeCapability()).toMatchObject({ configured: true, read: "ok", write: false, writeDenied: true });
    expect(store.get(103)!.status).toBe("pending");
  });

  it("a 403 on the first write is treated as a read-only key too", async () => {
    const { orders, woo } = await loadWith("ck_ro403");
    const out = await orders.executeAction(input({ action: "bacs_paid", orderId: "102", expectedStatus: "on-hold" }), "x@example.com");
    expect(out).toMatchObject({ ok: false, status: 403 });
    expect(woo.storeCapability().writeDenied).toBe(true);
    expect(store.get(102)!.status).toBe("on-hold");
  });

  it("without WOO_ADMIN_WRITE=1 nothing is written", async () => {
    const { orders, woo } = await loadWith("ck_rw", "");
    expect(woo.storeCapability().write).toBe(false);
    expect(await orders.executeAction(input({}), "x@example.com")).toMatchObject({ ok: false, status: 403 });
    expect(writes).toEqual([]);
  });

  it("backfill: copies only this site's past orders from the store, skips logged ones, and is read-only", async () => {
    const { orders } = await loadWith("ck_read");
    const consent = "[Onay: sözleşme 2026-11-05 · 2026-11-20T09:15:00.000Z · IP 203.0.113.9]";
    const order = (id: number, at: string, note: string) => ({
      id, number: String(id), status: "processing", date_created_gmt: at, payment_method: "cod", customer_note: note, total: "150.00", shipping_total: "59.90", fee_lines: [],
      line_items: [{ product_id: 1, name: "Pil", quantity: 1, price: 90.1, total: "90.10" }],
      billing: { first_name: "Ali", last_name: "Kaya", phone: "05550000000", email: "ali@example.com", address_1: "Sok. 2", city: "Çankaya", state: "TR06" },
    });
    importOrders = [order(201, "2026-11-15T08:00:00", `Akşam gelin ${consent}`), order(202, "2026-11-16T08:00:00", "teknokalite müşterisi"), order(101, "2026-11-17T08:00:00", consent)];
    const out = await orders.importStoreOrders("baba@example.com");
    expect(out).toMatchObject({ ok: true, added: 1, scanned: 3, siteOrders: 2, more: false });
    const log = await (await import("@/lib/orderLog")).readOrderLog(dir);
    expect(log.map((r) => r.id).sort()).toEqual(["101", "102", "103", "201"]);
    expect(log.find((r) => r.id === "201")).toMatchObject({ address: { city: "Ankara", note: "Akşam gelin" }, customer: { name: "Ali Kaya" } });
    expect(writes).toEqual([]);
    expect(await orders.importStoreOrders("baba@example.com")).toMatchObject({ ok: true, added: 0 });
    const audit = await readFile(path.join(dir, "admin-audit.jsonl"), "utf8");
    expect(audit).toContain('"action":"import"');
    expect(audit).not.toContain("ali@example.com");
    expect(orders.validImportAfter("2026-11-15T08:00:00")).toBe(true);
    for (const bad of ["2026-11-15", "2026-11-15T08:00:00Z", "x", 5]) expect(orders.validImportAfter(bad)).toBe(false);
    importOrders = [];
  });

  it("pressing 'Evet' again after a store error really tries again (failures are not replayed from memory)", async () => {
    const { orders } = await loadWith("ck_rw");
    const i = input({});
    fake.failPuts = 1; // customer note goes out, then the status change fails
    const first = await orders.executeAction(i, "baba@example.com");
    expect(first).toMatchObject({ ok: false, status: 502 });
    expect(first.message).toMatch(/tekrar deneyin/);
    expect(store.get(101)!.status).toBe("processing");
    // the same request id again (the button stays enabled): reaches the store, no second customer note
    const retry = await orders.executeAction(i, "baba@example.com");
    expect(retry).toMatchObject({ ok: true, newStatus: "completed" });
    expect(store.get(101)!.notes.filter((n) => n.customer_note)).toHaveLength(1);
    // a success is still answered once
    expect(await orders.executeAction(i, "baba@example.com")).toEqual(retry);
    expect(writes.filter((w) => w.startsWith("status:"))).toEqual(["status:101:completed"]);
  });

  it("the confirm button gets a new request id after a refusal, and keeps it when no answer came", () => {
    const make = () => "fresh-id-123";
    expect(nextRequestId("old-id-123", "refused", make)).toBe("fresh-id-123");
    expect(nextRequestId("old-id-123", "none", make)).toBe("old-id-123");
    expect(nextRequestId("old-id-123", "ok", make)).toBe("old-id-123");
  });

  it("orders the site never logged are not touched", async () => {
    const { orders } = await loadWith("ck_rw");
    store.set(999, { id: 999, status: "processing", payment_method: "cod", date_paid: null, notes: [] });
    expect(await orders.executeAction(input({ orderId: "999" }), "x@example.com")).toMatchObject({ ok: false, status: 404 });
  });
});

describe("login route", () => {
  let dir: string;
  const PASSWORD = "Kz8-vq2!mRt7wp";
  const users = `baba@example.com:${hashPassword(PASSWORD)}`;
  const load = async (extra: Record<string, string> = {}) => {
    vi.stubEnv("ADMIN_USERS", users);
    vi.stubEnv("ADMIN_SESSION_SECRET", SECRET);
    vi.stubEnv("DATA_DIR", dir);
    for (const [k, v] of Object.entries(extra)) vi.stubEnv(k, v);
    vi.resetModules();
    return import("@/app/yonetim/api/giris/route");
  };
  const post = (route: { POST: (r: Request) => Promise<Response> }, body: object, headers: Record<string, string> = {}) =>
    route.POST(new Request("http://localhost:3000/yonetim/api/giris", { method: "POST", headers: { host: "localhost:3000", origin: "http://localhost:3000", "content-type": "application/json", "x-forwarded-for": "203.0.113.7", ...headers }, body: JSON.stringify(body) }));
  const ownerHash = users.slice(users.indexOf(":") + 1);
  /** The Cookie header of a browser the owner logged in from before. */
  const deviceCookie = (email = "baba@example.com", hash = ownerHash) => `mxc_admin_device=${createDeviceToken({ email, hash }, SECRET)}`;
  const cookieValue = (res: Response, name: string) => res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`))?.split(";")[0].slice(name.length + 1);

  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "mxc-login-"));
  });
  afterEach(async () => {
    vi.doUnmock("next/headers");
    vi.unstubAllEnvs();
    vi.resetModules();
    await rm(dir, { recursive: true, force: true });
  });

  it("is a 404 when the owner screen is not configured", async () => {
    const route = await load({ ADMIN_USERS: "" });
    expect((await post(route, { email: "baba@example.com", password: PASSWORD })).status).toBe(404);
  });

  it("answers 404 to every other method when switched off (no 405 / Allow header revealing the area), 405 when on", async () => {
    const methods = ["GET", "HEAD", "PUT", "PATCH", "DELETE", "OPTIONS"] as const;
    const call = async (on: boolean) => {
      vi.stubEnv("ADMIN_USERS", on ? users : "");
      vi.stubEnv("ADMIN_SESSION_SECRET", SECRET);
      vi.stubEnv("DATA_DIR", dir);
      vi.resetModules();
      const routes = [await import("@/app/yonetim/api/giris/route"), await import("@/app/yonetim/api/islem/route"), await import("@/app/yonetim/api/cikis/route")];
      const out: number[] = [];
      for (const r of routes) {
        for (const m of methods) {
          const res = await (r as unknown as Record<string, () => Promise<Response>>)[m]();
          out.push(res.status);
          expect(res.headers.get("cache-control")).toContain("no-store");
          if (!on) expect(res.headers.get("allow")).toBeNull();
        }
      }
      return out;
    };
    expect(new Set(await call(false))).toEqual(new Set([404]));
    expect(new Set(await call(true))).toEqual(new Set([405]));
  });

  it("never writes what was typed into the e-mail field to the audit log unless it is an owner account", async () => {
    const route = await load();
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    // the password typed into the e-mail field (and "email password" pasted there), something in the password field
    expect((await post(route, { email: PASSWORD, password: "x" })).status).toBe(401);
    expect((await post(route, { email: `baba@example.com ${PASSWORD}`, password: "x" }, { "x-forwarded-for": "203.0.113.8" })).status).toBe(401);
    // a well-formed but unknown e-mail is not logged either; the owner's own e-mail is
    expect((await post(route, { email: "nobody@example.com", password: "Wrong-pass-1" }, { "x-forwarded-for": "203.0.113.9" })).status).toBe(401);
    expect((await post(route, { email: "baba@example.com", password: "Wrong-pass-1" }, { "x-forwarded-for": "203.0.113.9" })).status).toBe(401);
    // lockout of the address that typed the password: still not logged
    for (let i = 0; i < 4; i++) await post(route, { email: `${PASSWORD}${i}`, password: "x" });
    expect((await post(route, { email: PASSWORD, password: "x" })).status).toBe(429);
    const audit = await readFile(path.join(dir, "admin-audit.jsonl"), "utf8");
    expect(audit).not.toContain(PASSWORD.toLowerCase());
    expect(audit).not.toContain("nobody@example.com");
    expect(audit).toContain('"who":"(bilinmeyen)","action":"login","result":"fail"');
    expect(audit).toContain('"who":"(bilinmeyen)","action":"login","result":"locked"');
    expect(audit).toContain('"who":"baba@example.com","action":"login","result":"fail"');
    expect(JSON.stringify(err.mock.calls)).not.toContain(PASSWORD.toLowerCase());
    err.mockRestore();
  });

  it("is a 404 when the session secret is reused from another setting", async () => {
    const route = await load({ ORDER_COOKIE_SECRET: SECRET });
    expect((await post(route, { email: "baba@example.com", password: PASSWORD })).status).toBe(404);
  });

  it("refuses a request from another site", async () => {
    const route = await load();
    expect((await post(route, { email: "baba@example.com", password: PASSWORD }, { origin: "https://evil.example" })).status).toBe(403);
    expect((await post(route, { email: "baba@example.com", password: PASSWORD }, { origin: "" })).status).toBe(403);
  });

  it("logs in with a strict, HttpOnly, Secure session cookie for /yonetim only, plus a 180-day known-device cookie for the login endpoint", async () => {
    const route = await load();
    const res = await post(route, { email: " Baba@Example.com ", password: PASSWORD });
    expect(res.status).toBe(200);
    const cookie = res.headers.getSetCookie().find((c) => c.startsWith("mxc_admin=")) ?? "";
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=strict/i);
    expect(cookie).toMatch(/Path=\/yonetim(;|$)/);
    expect(cookie).toMatch(/Max-Age=43200/);
    const device = res.headers.getSetCookie().find((c) => c.startsWith("mxc_admin_device=")) ?? "";
    expect(device).toMatch(/HttpOnly/i);
    expect(device).toMatch(/Secure/i);
    expect(device).toMatch(/SameSite=strict/i);
    expect(device).toMatch(/Path=\/yonetim\/api\/giris(;|$)/);
    expect(device).toMatch(/Max-Age=15552000/);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const owners = parseAdminUsers(users).users;
    const deviceToken = decodeURIComponent(cookieValue(res, "mxc_admin_device")!);
    expect(readDeviceToken(deviceToken, SECRET, owners, "baba@example.com")).toBeDefined();
    // the long-lived cookie is no session
    expect(readSession(deviceToken, SECRET, owners)).toBeUndefined();
    expect(readSession(decodeURIComponent(cookieValue(res, "mxc_admin")!), SECRET, owners)?.email).toBe("baba@example.com");
  });

  it("a known device logs in while strangers keep the e-mail locked; other accounts' or pre-password-change cookies don't", async () => {
    const anneHash = hashPassword("Another-pass-77");
    const route = await load({ ADMIN_USERS: `${users},anne@example.com:${anneHash}` });
    // someone who knows the owner's e-mail locks it, five guesses from five addresses
    for (let i = 0; i < MAX_FAILS; i++) expect((await post(route, { email: "baba@example.com", password: `Wrong-pass-${i}` }, { "x-forwarded-for": `198.51.100.${i}` })).status).toBe(401);
    expect((await post(route, { email: "baba@example.com", password: PASSWORD }, { "x-forwarded-for": "192.0.2.1" })).status).toBe(429);
    // another owner's device cookie, or one from before a password change, is no way round the lock
    expect((await post(route, { email: "baba@example.com", password: PASSWORD }, { "x-forwarded-for": "192.0.2.1", cookie: deviceCookie("anne@example.com", anneHash) })).status).toBe(429);
    expect((await post(route, { email: "baba@example.com", password: PASSWORD }, { "x-forwarded-for": "192.0.2.1", cookie: deviceCookie("baba@example.com", hashPassword("Old-password-1")) })).status).toBe(429);
    // the browser the owner logged in from before gets in all the same
    const ok = await post(route, { email: "baba@example.com", password: PASSWORD }, { "x-forwarded-for": "192.0.2.1", cookie: `theme=dark; ${deviceCookie()}` });
    expect(ok.status).toBe(200);
    expect(cookieValue(ok, "mxc_admin_device")).toBeTruthy();
    const audit = await readFile(path.join(dir, "admin-audit.jsonl"), "utf8");
    expect(audit).toContain('"who":"baba@example.com","action":"login","result":"ok","detail":"known device"');
  });

  it("a known device's failures are charged to that device alone, never to the e-mail or the address", async () => {
    const route = await load();
    const cookie = deviceCookie();
    for (let i = 0; i < MAX_FAILS; i++) expect((await post(route, { email: "baba@example.com", password: `Wrong-pass-${i}` }, { "x-forwarded-for": `198.51.100.${i}`, cookie })).status).toBe(401);
    // the device has used its 5 guesses, from whatever address (a stolen cookie is no way round the rule)...
    expect((await post(route, { email: "baba@example.com", password: PASSWORD }, { "x-forwarded-for": "192.0.2.7", cookie })).status).toBe(429);
    // ...while the e-mail itself was never charged
    expect((await post(route, { email: "baba@example.com", password: PASSWORD }, { "x-forwarded-for": "192.0.2.8" })).status).toBe(200);
    // an address that strangers locked (on some hosts it is only a copyable browser fingerprint) does not lock a known
    // device out: only the device's own counter applies to it
    for (let i = 0; i < MAX_FAILS; i++) await post(route, { email: `u${i}@example.com`, password: "Wrong-pass-1" }, { "x-forwarded-for": "192.0.2.9" });
    expect((await post(route, { email: "x@example.com", password: "Wrong-pass-1" }, { "x-forwarded-for": "192.0.2.9" })).status).toBe(429);
    expect((await post(route, { email: "baba@example.com", password: PASSWORD }, { "x-forwarded-for": "192.0.2.9", cookie: deviceCookie() })).status).toBe(200);
  });

  it(`caps password checks shop-wide (${LOGIN_FUSE.limit} a minute), counting only requests that reach one; a known device has a capped budget of its own`, async () => {
    const route = await load();
    // five failures lock this address; the refusals after that, and empty forms, run no password check and cost nothing
    for (let i = 0; i < MAX_FAILS; i++) expect((await post(route, { email: `u${i}@example.com`, password: "Wrong-pass-1" })).status).toBe(401);
    for (let i = 0; i < 5; i++) expect((await post(route, { email: "x@example.com", password: "Wrong-pass-1" })).status).toBe(429);
    expect((await post(route, { email: "x@example.com", password: "" }, { "x-forwarded-for": "203.0.113.200" })).status).toBe(401);
    // a flood from rotating addresses uses up the rest...
    const rest = await Promise.all(
      Array.from({ length: LOGIN_FUSE.limit - MAX_FAILS }, (_, i) => post(route, { email: `r${i}@example.com`, password: "Wrong-pass-1" }, { "x-forwarded-for": `198.51.100.${i + 1}` })),
    );
    expect(rest.map((r) => r.status)).toEqual(rest.map(() => 401));
    // ...and then no browser without a known-device cookie gets a check, even with the right password
    const capped = await post(route, { email: "baba@example.com", password: PASSWORD }, { "x-forwarded-for": "192.0.2.50" });
    expect(capped.status).toBe(429);
    expect((await capped.json()).error).toBe("Çok fazla giriş denemesi; birkaç dakika sonra tekrar deneyin.");
    expect(capped.headers.get("retry-after")).toBe("60");
    expect(capped.headers.get("cache-control")).toContain("no-store");
    // the owner's known browser still logs in, within a budget of its own that is capped as well
    expect((await post(route, { email: "baba@example.com", password: PASSWORD }, { "x-forwarded-for": "192.0.2.51", cookie: deviceCookie() })).status).toBe(200);
    const more = await Promise.all(
      Array.from({ length: KNOWN_DEVICE_FUSE.limit - 1 }, (_, i) => post(route, { email: "baba@example.com", password: "Wrong-pass-1" }, { "x-forwarded-for": `192.0.2.${60 + i}`, cookie: deviceCookie() })),
    );
    expect(more.map((r) => r.status)).toEqual(more.map(() => 401));
    expect((await post(route, { email: "baba@example.com", password: PASSWORD }, { "x-forwarded-for": "192.0.2.99", cookie: deviceCookie() })).status).toBe(429);
    const audit = await readFile(path.join(dir, "admin-audit.jsonl"), "utf8");
    expect(audit).toContain('"who":"baba@example.com","action":"login","result":"limited"');
  });

  it("logout ends the session but leaves the known-device cookie in place", async () => {
    const route = await load();
    const login = await post(route, { email: "baba@example.com", password: PASSWORD });
    const token = decodeURIComponent(cookieValue(login, "mxc_admin")!);
    const session = readSession(token, SECRET, parseAdminUsers(users).users)!;
    // the route reads its session through next/headers, which only exists inside a real request
    vi.doMock("next/headers", () => ({ cookies: async () => ({ get: (name: string) => (name === "mxc_admin" ? { name, value: token } : undefined) }) }));
    vi.resetModules();
    const logout = await import("@/app/yonetim/api/cikis/route");
    const res = await logout.POST(
      new Request("http://localhost:3000/yonetim/api/cikis", {
        method: "POST",
        headers: { host: "localhost:3000", origin: "http://localhost:3000", "x-csrf-token": csrfToken(session, SECRET), cookie: `mxc_admin=${token}; ${deviceCookie()}` },
      }),
    );
    expect(res.status).toBe(200);
    const cleared = res.headers.getSetCookie();
    expect(cleared.find((c) => c.startsWith("mxc_admin="))).toMatch(/Max-Age=0/);
    expect(cleared.some((c) => c.startsWith("mxc_admin_device="))).toBe(false);
  });

  it("answers the same generic error for a wrong password and an unknown user, locks after 5 failures, never logs the password", async () => {
    const route = await load();
    const unknown = await post(route, { email: "nobody@example.com", password: "Wrong-pass-1" });
    const wrong = await post(route, { email: "baba@example.com", password: "Wrong-pass-1" });
    expect(unknown.status).toBe(401);
    expect(await wrong.json()).toEqual(await unknown.json());
    for (let i = 0; i < 3; i++) expect((await post(route, { email: "baba@example.com", password: `Wrong-pass-${i}` })).status).toBe(401);
    // this address has used its 5 guesses: locked for every e-mail
    expect((await post(route, { email: "other@example.com", password: "Wrong-pass-9" })).status).toBe(429);
    // the e-mail's 5th failure comes from elsewhere; then even the right password from a third address is locked out
    expect((await post(route, { email: "baba@example.com", password: "Wrong-pass-8" }, { "x-forwarded-for": "198.51.100.9" })).status).toBe(401);
    const locked = await post(route, { email: "baba@example.com", password: PASSWORD }, { "x-forwarded-for": "192.0.2.44" });
    expect(locked.status).toBe(429);
    expect(locked.headers.get("retry-after")).toBeTruthy();
    const audit = await readFile(path.join(dir, "admin-audit.jsonl"), "utf8");
    expect(audit).toContain('"result":"fail"');
    expect(audit).toContain('"result":"locked"');
    expect(audit).not.toContain("Wrong-pass");
    expect(audit).not.toContain(PASSWORD);
  });

  it(`10 overlapping wrong guesses for one e-mail get exactly ${MAX_FAILS} password checks, the rest 429`, async () => {
    const route = await load();
    const res = await Promise.all(
      Array.from({ length: 10 }, (_, i) => post(route, { email: "baba@example.com", password: `Wrong-pass-${i}` }, { "x-forwarded-for": `198.51.100.${i + 1}` })),
    );
    expect(res.map((r) => r.status).sort((a, b) => a - b)).toEqual([...Array(MAX_FAILS).fill(401), ...Array(10 - MAX_FAILS).fill(429)]);
    // the e-mail is locked now, even for the right password from a fresh address
    expect((await post(route, { email: "baba@example.com", password: PASSWORD }, { "x-forwarded-for": "192.0.2.77" })).status).toBe(429);
    const audit = (await readFile(path.join(dir, "admin-audit.jsonl"), "utf8")).split("\n");
    expect(audit.filter((l) => l.includes('"who":"baba@example.com","action":"login","result":"fail"'))).toHaveLength(MAX_FAILS);
  });

  it("the right password still gets in while wrong guesses for the same e-mail overlap it, and leaves no failure on its address", async () => {
    const route = await load();
    // this address has used 4 of its 5 guesses on other e-mails
    for (let i = 0; i < MAX_FAILS - 1; i++) expect((await post(route, { email: `u${i}@example.com`, password: "Wrong-pass-1" })).status).toBe(401);
    const res = await Promise.all([
      ...Array.from({ length: MAX_FAILS - 1 }, (_, i) => post(route, { email: "baba@example.com", password: `Wrong-pass-${i}` }, { "x-forwarded-for": `198.51.100.${i + 1}` })),
      post(route, { email: "baba@example.com", password: PASSWORD }),
    ]);
    expect(res.map((r) => r.status)).toEqual([...Array(MAX_FAILS - 1).fill(401), 200]);
    // the login was not this address's 5th failure: it has one guess left, then it is locked
    expect((await post(route, { email: "u9@example.com", password: "Wrong-pass-1" })).status).toBe(401);
    expect((await post(route, { email: "u9@example.com", password: "Wrong-pass-1" })).status).toBe(429);
  });

  it("a request the shop-wide cap turns away costs its address and e-mail nothing (no password was checked)", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: Date.parse("2026-12-04T10:00:00Z") });
    try {
      const route = await load();
      const flood = await Promise.all(
        Array.from({ length: LOGIN_FUSE.limit }, (_, i) => post(route, { email: `r${i}@example.com`, password: "Wrong-pass-1" }, { "x-forwarded-for": `198.51.100.${i + 1}` })),
      );
      expect(flood.map((r) => r.status)).toEqual(flood.map(() => 401));
      // more refusals than the 5 guesses an address or an e-mail has: each one is the cap, never the lock
      for (let i = 0; i < MAX_FAILS + 1; i++) {
        const capped = await post(route, { email: "baba@example.com", password: PASSWORD }, { "x-forwarded-for": "192.0.2.30" });
        expect(capped.status).toBe(429);
        expect((await capped.json()).error).toBe("Çok fazla giriş denemesi; birkaç dakika sonra tekrar deneyin.");
      }
      // once the cap has room again, neither that address nor the e-mail is locked
      vi.setSystemTime(Date.now() + LOGIN_FUSE.windowMs + 1000);
      expect((await post(route, { email: "baba@example.com", password: PASSWORD }, { "x-forwarded-for": "192.0.2.30" })).status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });

  it("an owner login from a known device starts that device's count over but leaves strangers' count on the e-mail alone", async () => {
    const route = await load();
    const cookie = deviceCookie();
    // strangers lock the e-mail
    for (let i = 0; i < MAX_FAILS; i++) expect((await post(route, { email: "baba@example.com", password: `Wrong-pass-${i}` }, { "x-forwarded-for": `198.51.100.${i}` })).status).toBe(401);
    // the owner's own browser mistypes a few times, then gets in
    for (let i = 0; i < 3; i++) expect((await post(route, { email: "baba@example.com", password: `Typo-pass-${i}` }, { "x-forwarded-for": `192.0.2.${i}`, cookie })).status).toBe(401);
    expect((await post(route, { email: "baba@example.com", password: PASSWORD }, { "x-forwarded-for": "192.0.2.10", cookie })).status).toBe(200);
    // the owner's login handed strangers no fresh guesses: the e-mail stays locked for every browser without the cookie
    expect((await post(route, { email: "baba@example.com", password: "Wrong-pass-9" }, { "x-forwarded-for": "198.51.100.50" })).status).toBe(429);
    // the device has its full 5 again
    for (let i = 0; i < MAX_FAILS; i++) expect((await post(route, { email: "baba@example.com", password: `Typo-pass-${i}` }, { "x-forwarded-for": `192.0.2.${20 + i}`, cookie })).status).toBe(401);
    const locked = await post(route, { email: "baba@example.com", password: PASSWORD }, { "x-forwarded-for": "192.0.2.30", cookie });
    expect(locked.status).toBe(429);
    expect((await locked.json()).error).toMatch(/hatalı deneme/);
  });
});
