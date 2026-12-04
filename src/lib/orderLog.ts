import "server-only";
import { after } from "next/server";
import { appendFile, chmod, mkdir, open, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "./env";
import type { CheckoutPayload, OrderSummary, PaymentMethod, Product } from "./types";

/**
 * The owner screen's own record of every order this site created: <DATA_DIR>/admin-orders.jsonl, one JSON line per
 * order, file mode 0600. It is what /yonetim lists, so the screen works even without any store key (Store API orders
 * can't be read back from the store without one).
 *
 * KVKK: personal data is kept for the screen only, and only for RETENTION_DAYS; older lines are dropped on the next
 * write. The order key (which opens the order on the store) is never stored.
 */
export const ORDER_LOG_FILE = "admin-orders.jsonl";
export const RETENTION_DAYS = 365;
const DAY = 86_400_000;
/** A runaway file (a flood of fake orders) must not fill the hosting disk. ~40,000 orders. */
const MAX_FILE_BYTES = 40 * 1024 * 1024;
let maxFileBytes = MAX_FILE_BYTES;

export interface OrderLogLine {
  sku: string;
  name: string;
  /** Cards in the pack (1 for a single card) and pieces in total, so "CR2032 ×2 kart" can be read at a glance. */
  cards: number;
  pieces?: number;
  qty: number;
  unitPrice: number;
}

export interface OrderLogRecord {
  v: 1;
  id: string;
  number: string;
  createdAt: string;
  /** How the order was created: store-api (public Store API), woocommerce (REST) or local (development). */
  mode: OrderSummary["source"];
  payment: PaymentMethod;
  status: string;
  totals: { items: number; shipping: number; fees: number; total: number };
  lines: OrderLogLine[];
  customer: { name: string; phone: string; email: string };
  address: { line1: string; district: string; city: string; postcode?: string; note?: string };
  /** Set on records copied from the store afterwards (Ayarlar → geçmiş siparişler), not written at checkout. */
  importedAt?: string;
}

const round = (n: number) => Math.round(n * 100) / 100;

export function orderRecordFrom(order: OrderSummary, lines: { product: Product; quantity: number }[], payload: CheckoutPayload, priced?: { shipping: number; codFee: number }): OrderLogRecord {
  const items = round(lines.reduce((s, l) => s + l.product.price * l.quantity, 0));
  const shipping = round(order.shipping ?? priced?.shipping ?? 0);
  const fees = round(order.fees ?? priced?.codFee ?? 0);
  return {
    v: 1,
    id: order.id,
    number: order.number,
    createdAt: order.createdAt,
    mode: order.source,
    payment: payload.payment,
    status: order.status,
    totals: { items, shipping, fees, total: round(order.total) },
    lines: lines.map((l) => ({
      sku: l.product.sku,
      name: l.product.name,
      cards: l.product.cards ?? 1,
      pieces: l.product.countUnknown ? undefined : l.product.packSize,
      qty: l.quantity,
      unitPrice: l.product.price,
    })),
    customer: { name: `${payload.customer.firstName} ${payload.customer.lastName}`.trim(), phone: payload.customer.phone, email: payload.customer.email },
    address: { line1: payload.address.line1, district: payload.address.district, city: payload.address.city, postcode: payload.address.postcode || undefined, note: payload.address.note || undefined },
  };
}

const isRecord = (x: unknown): x is OrderLogRecord =>
  typeof x === "object" && x !== null && (x as OrderLogRecord).v === 1 && typeof (x as OrderLogRecord).id === "string" && typeof (x as OrderLogRecord).createdAt === "string";

const fresh = (r: OrderLogRecord, now: number) => {
  const t = Date.parse(r.createdAt);
  return Number.isFinite(t) && now - t <= RETENTION_DAYS * DAY;
};

/** Every record still inside the retention window, oldest first. A broken line (half-written by a crash) is skipped. */
export async function readOrderLog(dir = env.dataDir, now = Date.now()): Promise<OrderLogRecord[]> {
  let text: string;
  try {
    text = await readFile(path.join(dir, ORDER_LOG_FILE), "utf8");
  } catch {
    return [];
  }
  const out: OrderLogRecord[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      const r = JSON.parse(line);
      if (isRecord(r) && fresh(r, now)) out.push(r);
    } catch {
      /* skip */
    }
  }
  return out;
}

/**
 * Writes are queued inside the process AND hold a lock file next to the log (<log>.lock, created with O_EXCL), so a
 * prune (read, filter, rename over the log) can never lose a line appended at the same moment — not by this process
 * and not by another one (Passenger may run several app processes). A lock left by a crashed process is broken once
 * it is older than LOCK_STALE_MS.
 */
let queue: Promise<unknown> = Promise.resolve();
const serial = <T>(fn: () => Promise<T>): Promise<T> => {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
};

export const LOCK_STALE_MS = 10_000;
const LOCK_WAIT_MS = 15_000;
const lockPath = (dir: string) => path.join(dir, `${ORDER_LOG_FILE}.lock`);

async function withFileLock<T>(dir: string, fn: () => Promise<T>): Promise<T> {
  const lock = lockPath(dir);
  const deadline = Date.now() + LOCK_WAIT_MS;
  for (;;) {
    try {
      const fh = await open(lock, "wx", 0o600);
      await fh.writeFile(String(process.pid)).finally(() => fh.close());
      break;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
      const age = await stat(lock).then((s) => Date.now() - s.mtimeMs).catch(() => 0);
      if (age > LOCK_STALE_MS) {
        await unlink(lock).catch(() => {});
        continue;
      }
      if (Date.now() > deadline) throw new Error("order log is locked by another process");
      await new Promise((r) => setTimeout(r, 20));
    }
  }
  try {
    return await fn();
  } finally {
    await unlink(lock).catch(() => {});
  }
}

const locked = <T>(dir: string, fn: () => Promise<T>) => serial(() => withFileLock(dir, fn));

async function pruneUnlocked(dir: string, now: number) {
  const file = path.join(dir, ORDER_LOG_FILE);
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch {
    return 0;
  }
  const lines = text.split("\n").filter((l) => l.trim());
  const keep = lines.filter((l) => {
    try {
      const r = JSON.parse(l);
      return isRecord(r) && fresh(r, now);
    } catch {
      return false;
    }
  });
  if (keep.length === lines.length) return 0;
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, keep.length ? keep.join("\n") + "\n" : "", { mode: 0o600 });
  await rename(tmp, file);
  return lines.length - keep.length;
}

/** Drops records older than RETENTION_DAYS (and broken lines). Returns how many were removed. */
export const pruneOrderLog = (dir = env.dataDir, now = Date.now()) => locked(dir, () => pruneUnlocked(dir, now));

let lastPrune = 0;

const sizeOf = (file: string) => stat(file).then((s) => s.size).catch(() => 0);

export async function appendOrderLog(record: OrderLogRecord, dir = env.dataDir, now = Date.now()): Promise<void> {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  return locked(dir, async () => {
    const file = path.join(dir, ORDER_LOG_FILE);
    // A full file is pruned first: once the old records have expired the log takes orders again on its own.
    if ((await sizeOf(file)) >= maxFileBytes) {
      lastPrune = now;
      await pruneUnlocked(dir, now);
      if ((await sizeOf(file)) >= maxFileBytes) throw new Error(`order log is full (${maxFileBytes} bytes)`);
    }
    await appendFile(file, JSON.stringify(record) + "\n", { mode: 0o600 });
    // appendFile's mode only applies when it creates the file; a file copied in by hand keeps whatever it had.
    await chmod(file, 0o600).catch(() => {});
    // At most once an hour per process: the retention is counted in days.
    if (now - lastPrune > 3_600_000) {
      lastPrune = now;
      await pruneUnlocked(dir, now);
    }
  });
}

/**
 * Adds records that are not in the log yet (by id) and keeps the file in time order, so the newest-first views stay
 * right when older orders are added later (the store backfill). Same lock as an append; the file is rewritten through
 * a temporary file and a rename, like a prune, and expired or broken lines are dropped on the way. Returns how many
 * were added.
 */
export async function mergeOrderLog(records: OrderLogRecord[], dir = env.dataDir, now = Date.now()): Promise<number> {
  if (!records.length) return 0;
  await mkdir(dir, { recursive: true, mode: 0o700 });
  return locked(dir, async () => {
    const file = path.join(dir, ORDER_LOG_FILE);
    let text = "";
    try {
      text = await readFile(file, "utf8");
    } catch {
      /* no log yet */
    }
    const kept: OrderLogRecord[] = [];
    for (const line of text.split("\n")) {
      if (!line.trim()) continue;
      try {
        const r = JSON.parse(line);
        if (isRecord(r) && fresh(r, now)) kept.push(r);
      } catch {
        /* broken line: dropped */
      }
    }
    const ids = new Set(kept.map((r) => r.id));
    const added = records.filter((r) => isRecord(r) && fresh(r, now) && !ids.has(r.id) && (ids.add(r.id), true));
    if (!added.length) return 0;
    // Stable sort by time: lines with the same time keep their order (an existing record stays before an import).
    const all = [...kept, ...added].map((r, i) => ({ r, i })).sort((a, b) => a.r.createdAt.localeCompare(b.r.createdAt) || a.i - b.i);
    const body = all.map(({ r }) => JSON.stringify(r)).join("\n") + "\n";
    if (Buffer.byteLength(body) >= maxFileBytes) throw new Error(`order log would be full (${maxFileBytes} bytes)`);
    const tmp = `${file}.${process.pid}.tmp`;
    await writeFile(tmp, body, { mode: 0o600 });
    await rename(tmp, file);
    await chmod(file, 0o600).catch(() => {});
    return added.length;
  });
}

/** Test hook: the size cap (bytes); no argument restores the default. */
export const setOrderLogLimit = (bytes = MAX_FILE_BYTES) => {
  maxFileBytes = bytes;
};

/** Test hook: the next append prunes again. */
export const resetPruneClock = () => {
  lastPrune = 0;
};

/**
 * Records an order after the response has been sent (next/server `after`), so the checkout never waits for the disk
 * and a failed write can never turn a created order into an error. Outside a request (unit tests) it runs detached.
 * Only the order id goes to the log on failure, never the personal data.
 */
export function scheduleOrderLog(build: () => OrderLogRecord, then?: () => Promise<void>) {
  const task = async () => {
    let id = "?";
    try {
      const record = build();
      id = record.id;
      await appendOrderLog(record);
    } catch (err) {
      console.error("[order-log] could not record order", id, (err as Error).message);
    }
    // Whatever reads the log next (the Sentos hand-off) runs once the record is there.
    await then?.().catch(() => {});
  };
  try {
    after(task);
  } catch {
    void task();
  }
}

/** For /api/health: can the log be written (folder exists or can be created, and is writable)? No content, no PII. */
export async function orderLogWritable(dir = env.dataDir): Promise<boolean> {
  try {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const probe = path.join(dir, `.write-probe-${process.pid}`);
    await writeFile(probe, "", { mode: 0o600 });
    await unlink(probe);
    return true;
  } catch {
    return false;
  }
}
