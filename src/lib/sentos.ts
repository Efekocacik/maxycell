import "server-only";
import { randomBytes } from "node:crypto";
import { chmod, mkdir, open, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "./env";
import { audit } from "./adminAudit";
import { readOrderLog } from "./orderLog";
import { storeClient, storeOrderStatus, storeRead } from "./wooAdmin";
import { provinceName } from "@/data/provinces";
import { createSentosClient, isDuplicateOrder, SentosError, type SentosChannel, type SentosClient } from "./sentosClient";
import { emptyState, LOOKUPS_PER_RUN, MAX_TRIES, planSync, SEND_WINDOW_DAYS, SENTOS_CHANNEL, sentosOrderFrom, istanbulDateTime, type OrderLookup, type SyncState } from "./sentosOrder";

/**
 * Files the site's orders in Sentos under the "Maxycell" sales channel (rules in sentosOrder.ts).
 *
 * Off unless SENTOS_ORDER_PUSH=1. Each order is sent once:
 *  - <DATA_DIR>/sentos-orders.json (0600) remembers what Sentos accepted. A send is written down as "started" BEFORE the
 *    request and as "sent" after it, so a crash or a lost answer never turns into a blind second order: the next try is
 *    refused by Sentos as a duplicate (same order_id) and recorded as sent.
 *  - A run holds a lock file, so two app processes never send at the same time.
 *  - An outage (timeout, network, 5xx, 429) stops the run without counting against the order; only a definite refusal
 *    of the content counts, and after MAX_TRIES the order waits for the owner.
 * A cancelled / refunded / trashed / deleted store order is cancelled in Sentos with its stock put back, but only on the
 * store's own word: an order missing from the store's list is read one by one first (see planSync), and an order whose
 * read fails is not cancelled (the run is marked with a warning naming it).
 * Only orders this site wrote to its log at checkout are sent; records the backfill copied from the store (importedAt)
 * never are, not even as a retry: the backfill recognises site orders by a note text any teknokalite customer could type.
 *
 * Runs: right after an order (cash on delivery is accepted at once), from the cron job (/api/sentos/sync, every
 * 10 minutes, picks up card and bank transfer orders once paid) and from the owner screen (Ayarlar → Sentos).
 * Nothing here stores keys or customer data: the state file holds store order ids, Sentos ids, times and scrubbed reasons.
 */
export const SENTOS_STATE_FILE = "sentos-orders.json";
const LOCK_FILE = "sentos-sync.lock";
const LOCK_STALE_MS = 5 * 60_000;
/** Sentos allows 12 writes a minute; a run leaves room for the panel's own calls. */
const WRITES_PER_RUN = 10;
const DAY = 86_400_000;

let client: SentosClient | undefined | null = null;
function sentosClient(): SentosClient | undefined {
  if (client !== null) return client;
  try {
    client =
      env.sentosUrl && env.sentosKey && env.sentosSecret
        ? createSentosClient({ url: env.sentosUrl, key: env.sentosKey, secret: env.sentosSecret, allowLocal: !env.liveDeployment })
        : undefined;
  } catch (err) {
    console.error("[sentos] settings not usable:", (err as Error).message);
    client = undefined;
  }
  return client;
}
export const sentosConfigured = () => Boolean(sentosClient());

// ---------------------------------------------------------------- state file

/** No file yet = empty. Any other problem (unreadable, hand-edited, broken) throws: an empty history would resend everything. */
export async function readSentosState(dir = env.dataDir): Promise<SyncState> {
  let text: string;
  try {
    text = await readFile(path.join(dir, SENTOS_STATE_FILE), "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return emptyState();
    throw err;
  }
  const s = JSON.parse(text) as SyncState;
  if (!s || s.v !== 1 || !s.orders || typeof s.orders !== "object") throw new Error(`${SENTOS_STATE_FILE} is not a Sentos state file`);
  return s;
}

async function writeSentosState(state: SyncState, dir: string, now: number) {
  // Entries older than a year and a bit are dropped: the store order is long settled.
  for (const [id, s] of Object.entries(state.orders)) {
    const t = Date.parse(s.sentAt ?? s.lastTry ?? "");
    if (!Number.isFinite(t) || now - t > 400 * DAY) delete state.orders[id];
  }
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, SENTOS_STATE_FILE);
  const tmp = `${file}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  await writeFile(tmp, JSON.stringify(state), { mode: 0o600 });
  await rename(tmp, file);
  await chmod(file, 0o600).catch(() => {});
}

let running = false;
/**
 * One run at a time across processes (Passenger may run several). A lock left by a crash is broken after 5 minutes by
 * renaming it away first: only one process can win that rename, so two can never both take over.
 */
async function withRunLock<T>(dir: string, fn: () => Promise<T>): Promise<T | "busy"> {
  if (running) return "busy";
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const lock = path.join(dir, LOCK_FILE);
  const take = async () => {
    const fh = await open(lock, "wx", 0o600);
    await fh.writeFile(String(process.pid)).finally(() => fh.close());
  };
  try {
    await take();
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
    const age = await stat(lock).then((s) => Date.now() - s.mtimeMs).catch(() => 0);
    if (age <= LOCK_STALE_MS) return "busy";
    const away = `${lock}.stale.${process.pid}.${randomBytes(4).toString("hex")}`;
    try {
      await rename(lock, away);
    } catch {
      return "busy"; // another process broke it first
    }
    await unlink(away).catch(() => {});
    try {
      await take();
    } catch {
      return "busy";
    }
  }
  running = true;
  try {
    return await fn();
  } finally {
    running = false;
    await unlink(lock).catch(() => {});
  }
}

// ---------------------------------------------------------------- connection

export type SentosConnection = "unknown" | "ok" | "denied" | "error";
const conn = { state: "unknown" as SentosConnection, at: 0, ttl: 0, channels: [] as SentosChannel[], warehouseId: undefined as number | undefined };

const findOurChannel = (channels: SentosChannel[]) =>
  channels.find((c) => c.order_prefix === SENTOS_CHANNEL.order_prefix) ?? channels.find((c) => c.name?.trim().toLocaleLowerCase("tr") === SENTOS_CHANNEL.name.toLocaleLowerCase("tr"));

/** An outage: try again later, it says nothing about the order. */
const isOutage = (err: unknown) => !(err instanceof SentosError) || err.status >= 500 || err.rateLimited;

const describe = (err: unknown) =>
  err instanceof SentosError
    ? err.denied
      ? "Sentos anahtarı reddetti (anahtar/gizli anahtar yanlış ya da hesapta API eklentisi kapalı)."
      : err.rateLimited
        ? "Sentos dakikalık istek sınırına takıldı; birkaç dakika sonra tekrar denenir."
        : err.status >= 500
          ? `Sentos şu an yanıt vermiyor (${err.status}); sonra tekrar denenir.`
          : `Sentos kabul etmedi (${err.status}): ${err.detail}`
    : "Sentos'a ulaşılamadı; sonra tekrar denenir.";

/** How a store status undid the order, for the Sentos cancel note and the panel. */
const undoneOnStore = (status: string) => (status === "refunded" ? "iade edildi" : status === "trash" || status === "deleted" ? "silindi" : "iptal edildi");

/** Reads the sales channels (cached: 5 minutes when fine, 1 minute after a problem) and adopts an existing "Maxycell" channel. Never throws. */
export async function probeSentos(dir = env.dataDir, force = false): Promise<SentosConnection> {
  const c = sentosClient();
  if (!c) return "unknown";
  if (!force && conn.state !== "unknown" && Date.now() - conn.at < conn.ttl) return conn.state;
  try {
    conn.channels = await c.listChannels();
    conn.state = "ok";
    conn.ttl = 300_000;
  } catch (err) {
    // Being rate-limited proves the key works; keep what was known and look again in a minute.
    if (!(err instanceof SentosError && err.rateLimited)) conn.state = err instanceof SentosError && err.denied ? "denied" : "error";
    conn.ttl = 60_000;
    console.error("[sentos] probe failed:", (err as Error).message);
  }
  conn.at = Date.now();
  const ours = conn.state === "ok" ? findOurChannel(conn.channels) : undefined;
  if (ours && !env.sentosChannelId) {
    // Adopt under the run lock (never alongside a run's own writes); skipped when busy, the next look adopts it.
    await withRunLock(dir, async () => {
      const state = await readSentosState(dir);
      if (state.channelId !== ours.id) {
        state.channelId = ours.id;
        await writeSentosState(state, dir, Date.now());
      }
    }).catch((err) => console.error("[sentos] could not record the channel:", (err as Error).message));
  }
  return conn.state;
}

async function warehouseId(c: SentosClient): Promise<number> {
  if (env.sentosWarehouseId) return env.sentosWarehouseId;
  if (conn.warehouseId) return conn.warehouseId;
  const list = await c.listWarehouses();
  const first = list.find((w) => Number.isInteger(w.id) && w.id > 0);
  if (!first) throw new SentosError(422, "/warehouses", "Sentos'ta depo yok");
  conn.warehouseId = first.id;
  return first.id;
}

export interface SentosOutcome {
  ok: boolean;
  status: number;
  message: string;
  sent?: number;
  undone?: number;
  failed?: number;
}

const busyOutcome: SentosOutcome = { ok: true, status: 202, message: "Sentos işlemi zaten sürüyor; birazdan tekrar deneyin." };
const stateError = (err: unknown): SentosOutcome => {
  console.error("[sentos] state file problem:", (err as Error).message);
  return { ok: false, status: 500, message: `Sentos kayıt dosyası (${SENTOS_STATE_FILE}) okunamadı ya da yazılamadı; hiçbir şey gönderilmedi. Sunucudaki veri klasörünü kontrol edin.` };
};

/** Ayarlar → "Kanalı oluştur": finds the channel or creates it once. */
export async function ensureSentosChannel(who: string, ip?: string, dir = env.dataDir): Promise<SentosOutcome> {
  const c = sentosClient();
  if (!c) return { ok: false, status: 409, message: "Sentos bilgileri tanımlı değil (SENTOS_URL, SENTOS_API_KEY, SENTOS_API_SECRET)." };
  if (env.sentosChannelId) return { ok: true, status: 200, message: `Kanal ayar dosyasında sabit: #${env.sentosChannelId}.` };
  try {
    const out = await withRunLock(dir, async (): Promise<SentosOutcome> => {
      const state = await readSentosState(dir);
      try {
        const channels = await c.listChannels();
        let ours = findOurChannel(channels);
        const created = !ours;
        if (!ours) ours = await c.createChannel(SENTOS_CHANNEL);
        state.channelId = ours.id;
        await writeSentosState(state, dir, Date.now());
        conn.channels = created ? [...channels, ours] : channels;
        conn.state = "ok";
        conn.at = Date.now();
        conn.ttl = 300_000;
        await audit({ who, action: "sentos-channel", result: "ok", detail: `${created ? "created" : "found"} #${ours.id}`, ip });
        return { ok: true, status: 200, message: created ? `Sentos'ta "${SENTOS_CHANNEL.name}" satış kanalı açıldı (#${ours.id}).` : `"${ours.name}" kanalı zaten vardı (#${ours.id}); o kullanılacak.` };
      } catch (err) {
        // A file-system error (string code like EACCES) is the state file's problem, not Sentos's: reported as such.
        if (!(err instanceof SentosError) && typeof (err as NodeJS.ErrnoException).code === "string") throw err;
        await audit({ who, action: "sentos-channel", result: "refused", detail: (err as Error).message, ip });
        return { ok: false, status: 502, message: describe(err) };
      }
    });
    return out === "busy" ? busyOutcome : out;
  } catch (err) {
    return stateError(err);
  }
}

/**
 * Remembers that sending was seen switched off (cron and the panel call this), so switching it on again starts from
 * then instead of sending every order of the off period.
 */
export async function noteSentosPaused(dir = env.dataDir, now = Date.now()): Promise<void> {
  if (env.sentosPush) return;
  try {
    await withRunLock(dir, async () => {
      const state = await readSentosState(dir);
      if (!state.since || state.pausedAt) return;
      state.pausedAt = new Date(now).toISOString();
      await writeSentosState(state, dir, now);
    });
  } catch (err) {
    console.error("[sentos] could not note the pause:", (err as Error).message);
  }
}

/**
 * Sends the paid / accepted site orders that Sentos does not have yet, and cancels in Sentos what was cancelled on the
 * store. Safe to call any time: does nothing when switched off, busy or up to date.
 */
export async function syncSentos(who: string, ip?: string, dir = env.dataDir, now = Date.now()): Promise<SentosOutcome> {
  const c = sentosClient();
  if (!c) return { ok: false, status: 409, message: "Sentos bilgileri tanımlı değil." };
  if (!env.sentosPush) {
    await noteSentosPaused(dir, now);
    return { ok: false, status: 409, message: "Sentos'a sipariş gönderimi kapalı (SENTOS_ORDER_PUSH=1 değil)." };
  }
  if (!storeClient()) return { ok: false, status: 409, message: "Mağaza anahtarı (WOO_ADMIN_KEY) yok: siparişler mağazadan okunamıyor." };
  try {
    const out = await withRunLock(dir, () => runSync(c, who, ip, dir, now));
    return out === "busy" ? busyOutcome : out;
  } catch (err) {
    return stateError(err);
  }
}

async function runSync(c: SentosClient, who: string, ip: string | undefined, dir: string, now: number): Promise<SentosOutcome> {
  const state = await readSentosState(dir);
  const stamp = new Date(now).toISOString();
  /** A sent order the store's list left out whose one-by-one read failed: the run is shown with a warning. */
  let unreadable: string | undefined;
  const finish = async (outcome: SentosOutcome) => {
    state.lastRun = { at: stamp, ok: outcome.ok && !outcome.failed && !unreadable, message: outcome.message };
    await writeSentosState(state, dir, now);
    return outcome;
  };
  const channelId = env.sentosChannelId ?? state.channelId;
  if (!channelId) return { ok: false, status: 409, message: "Sentos'ta Maxycell satış kanalı seçilmedi: Ayarlar → Sentos → \"Kanalı oluştur\"." };
  // First run with sending on (or the first after it was off): start a little before now, so the order that triggered
  // this run is included but nothing older is. Written down at once, before any call can fail.
  if (!state.since || state.pausedAt) {
    state.since = new Date(now - 10 * 60_000).toISOString();
    delete state.pausedAt;
    await writeSentosState(state, dir, now);
  }
  const since = Date.parse(state.since);

  // Candidates: the site's recent orders (from its own log) and those in Sentos that could still be cancelled.
  // Backfilled records (importedAt) are left out: the backfill takes any store order whose note carries the consent
  // text, which a teknokalite customer could type too, and Sentos already has teknokalite's own orders.
  const log = await readOrderLog(dir, now);
  const imported = new Set(log.filter((r) => r.importedAt).map((r) => r.id));
  const recent = log.filter((r) => !r.importedAt && now - Date.parse(r.createdAt) <= SEND_WINDOW_DAYS * DAY && Date.parse(r.createdAt) >= since).map((r) => r.id);
  const open = Object.entries(state.orders)
    .filter(([, s]) => s.sentAt && !s.cancelledAt && now - Date.parse(s.sentAt) <= 90 * DAY)
    .map(([id]) => id);
  // An unanswered send is retried, unless the order is (by now) a backfilled one: those are never sent.
  const retry = Object.entries(state.orders)
    .filter(([id, s]) => !s.sentAt && s.uncertain && !imported.has(id))
    .map(([id]) => id);
  const ids = [...new Set([...recent, ...open, ...retry])];
  if (!ids.length) return finish({ ok: true, status: 200, message: "Gönderilecek sipariş yok.", sent: 0, undone: 0, failed: 0 });
  const store = await storeRead((s) => s.listOrdersFull(ids));
  if (!store) return finish({ ok: false, status: 502, message: "Siparişler mağazadan okunamadı (WOO_ADMIN_KEY); sonra tekrar denenir." });
  let plan = planSync(store, state, since, now, open);
  // Open orders the list left out: read one by one (capped, least recently read first), and decide only on what the
  // store said about each. A failed read stops the reads; the answers before it still count.
  const read = plan.lookup.length ? await lookUpOrders(plan.lookup.slice(0, LOOKUPS_PER_RUN)) : undefined;
  if (read) {
    plan = planSync(store, state, since, now, open, read.looked);
    unreadable = read.failed;
    // Every read tried goes to the back of the queue, the failed one too (only after planning: the daily check of an
    // unlisted order looks at the time of the read before this one).
    for (const id of [...read.looked.keys(), ...(read.failed ? [read.failed] : [])]) state.orders[id] = { ...state.orders[id], lookedAt: stamp };
  }
  // New or changed "unlisted" flags are named in the message; the panel keeps showing all of them.
  const newlyUnlisted = plan.unlisted.filter((u) => state.orders[u.wooId]?.unlisted !== u.status);
  for (const id of plan.unflag) state.orders[id] = { ...state.orders[id], unlisted: undefined, byHand: undefined };
  for (const u of plan.unlisted) state.orders[u.wooId] = { ...state.orders[u.wooId], unlisted: u.status };
  for (const u of plan.undoByHand) state.orders[u.wooId] = { ...state.orders[u.wooId], byHand: u.status };
  if (read || plan.unflag.length || plan.unlisted.length || plan.undoByHand.length) await writeSentosState(state, dir, now);

  let writes = 0;
  let sent = 0;
  let undone = 0;
  let failed = 0;
  let stop: string | undefined;

  if (plan.send.length) {
    let wh: number | undefined;
    try {
      wh = await warehouseId(c);
    } catch (err) {
      stop = describe(err);
    }
    for (const o of plan.send) {
      if (wh === undefined || writes >= WRITES_PER_RUN || stop) break;
      const id = String(o.id);
      const prev = state.orders[id] ?? {};
      const built = sentosOrderFrom(o, channelId, wh, provinceName);
      if (!built.ok) {
        state.orders[id] = { ...prev, tries: (prev.tries ?? 0) + 1, lastError: built.reason, lastTry: stamp };
        await writeSentosState(state, dir, now);
        failed++;
        continue;
      }
      // Written down before the request: if the answer is lost, the next run knows Sentos may already have it.
      state.orders[id] = { ...prev, uncertain: true, lastTry: stamp };
      await writeSentosState(state, dir, now);
      writes++;
      try {
        const created = await c.createOrder(built.body);
        state.orders[id] = { sentosId: created.id, sentAt: stamp, lastError: created.id ? undefined : "Sentos sipariş numarasını bildirmedi; iptal gerekirse elle yapılır" };
        sent++;
      } catch (err) {
        if (isDuplicateOrder(err)) {
          state.orders[id] = { ...prev, uncertain: undefined, sentAt: stamp, lastError: "Sentos'ta zaten vardı" };
          sent++;
        } else if (isOutage(err) || (err instanceof SentosError && err.denied)) {
          // Not the order's fault: stays "uncertain" (Sentos may have it), not counted, and the run stops here.
          state.orders[id] = { ...prev, uncertain: true, lastError: describe(err), lastTry: stamp };
          stop = describe(err);
        } else {
          state.orders[id] = { ...prev, uncertain: undefined, tries: (prev.tries ?? 0) + 1, lastError: describe(err), lastTry: stamp };
          failed++;
        }
      }
      await writeSentosState(state, dir, now);
    }
  }
  let cancelFailed = 0;
  for (const u of plan.undo) {
    if (writes >= WRITES_PER_RUN || stop) break;
    writes++;
    const prev = state.orders[u.wooId] ?? {};
    try {
      await c.cancelOrder(u.sentosId, `Mağazada ${undoneOnStore(u.status)} (teknokalite #${u.wooId})`, istanbulDateTime(stamp));
      state.orders[u.wooId] = { ...prev, cancelledAt: stamp, cancelTries: undefined, lastError: undefined };
      undone++;
    } catch (err) {
      if (isOutage(err) || (err instanceof SentosError && err.denied)) stop = describe(err);
      else {
        state.orders[u.wooId] = { ...prev, cancelTries: (prev.cancelTries ?? 0) + 1, lastError: `İptal: ${describe(err)}`, lastTry: stamp };
        cancelFailed++;
      }
    }
    await writeSentosState(state, dir, now);
  }

  const left = plan.send.length + plan.undo.length - sent - undone - failed - cancelFailed;
  const byHand = plan.undoByHand.map((u) => u.wooId);
  // Still to read: the ones past the cap or after a failed read (the failed one is named on its own).
  const unread = plan.lookup.length - (unreadable ? 1 : 0);
  const parts = [
    sent ? `${sent} sipariş Sentos'a gönderildi` : undefined,
    undone ? `${undone} sipariş Sentos'ta iptal edildi` : undefined,
    failed ? `${failed} sipariş Sentos'a kabul edilmedi` : undefined,
    cancelFailed ? `${cancelFailed} iptal Sentos'ta yapılamadı` : undefined,
    plan.stuck.length ? `${plan.stuck.length} sipariş elle kontrol bekliyor` : undefined,
    byHand.length ? `${byHand.length} iptal Sentos'ta elle yapılmalı (teknokalite #${byHand.join(", #")})` : undefined,
    newlyUnlisted.length ? `${newlyUnlisted.length} sipariş mağaza listesinde görünmüyor, Sentos'ta iptal edilmedi; bakılmalı (teknokalite #${newlyUnlisted.map((u) => `${u.wooId} "${u.status}"`).join(", #")})` : undefined,
    unreadable ? `mağaza listesinde görünmeyen teknokalite #${unreadable} siparişinin durumu mağazadan okunamadı; iptal edilmedi, sonraki çalışmalarda yeniden bakılır` : undefined,
    unread > 0 ? `mağaza listesinde görünmeyen ${unread} siparişe sonraki çalışmada bakılacak` : undefined,
    left > 0 ? `${left} işlem sonraki çalışmada` : undefined,
  ].filter(Boolean);
  const message = (stop ? `${stop} ` : "") + (parts.length ? `${parts.join("; ")}.` : stop ? "" : "Sentos güncel.");
  await audit({
    who,
    action: "sentos-sync",
    result: stop ? "stopped" : "ok",
    detail: `sent ${sent}, undone ${undone}, refused ${failed}, cancel refused ${cancelFailed}, stuck ${plan.stuck.length}, unlisted ${plan.unlisted.length}, unread ${plan.lookup.length}${unreadable ? ` (store read of #${unreadable} failed)` : ""}`,
    ip,
  });
  return finish({ ok: !stop, status: stop ? 502 : 200, message: message.trim(), sent, undone, failed: failed + cancelFailed });
}

/**
 * Reads sent orders the store's list left out, one by one, and stops at the first failed read (outage, refused, a 404
 * that is not the store's "no such order"): an outage is not hammered. The answers before it are kept and acted on;
 * the failed one concludes nothing, cancels nothing and counts no try.
 */
async function lookUpOrders(ids: string[]): Promise<{ looked: Map<string, OrderLookup>; failed?: string }> {
  const looked = new Map<string, OrderLookup>();
  for (const id of ids) {
    const r = await storeOrderStatus(id);
    if (!r) return { looked, failed: id };
    looked.set(id, r);
  }
  return { looked };
}

/**
 * After an order (called from the order log's after-response task, so the customer never waits): an accepted
 * cash-on-delivery order is filed in Sentos at once; paid card / transfer orders follow with the cron job.
 */
export async function sentosAfterOrder(): Promise<void> {
  if (!env.sentosPush || !sentosConfigured()) return;
  try {
    await syncSentos("(sipariş)");
  } catch (err) {
    console.error("[sentos] sync after order failed:", (err as Error).message);
  }
}

export interface SentosPanel {
  configured: boolean;
  host?: string;
  connection: SentosConnection;
  push: boolean;
  storeKey: boolean;
  channel?: { id: number; name?: string; fromSettings: boolean };
  since?: string;
  sent: number;
  cancelled: number;
  /** Store order ids that need a look, with the reason (no customer data). */
  problems: { id: string; reason: string; kind: "stuck" | "retrying" | "uncertain" | "cancel" | "byHand" | "unlisted" }[];
  lastRun?: SyncState["lastRun"];
  /** The state file could not be read: shown instead of made-up zeros. */
  stateError?: boolean;
}

/** What Ayarlar shows about Sentos. Never throws. */
export async function sentosPanel(dir = env.dataDir): Promise<SentosPanel> {
  const configured = sentosConfigured();
  const connection = configured ? await probeSentos(dir) : "unknown";
  if (configured) await noteSentosPaused(dir);
  let state: SyncState;
  let stateError = false;
  try {
    state = await readSentosState(dir);
  } catch (err) {
    console.error("[sentos] state file unreadable:", (err as Error).message);
    state = emptyState();
    stateError = true;
  }
  const channelId = env.sentosChannelId ?? state.channelId;
  const entries = Object.entries(state.orders);
  const problems: SentosPanel["problems"] = [];
  for (const [id, s] of entries) {
    if (!s.sentAt && (s.tries ?? 0) >= MAX_TRIES) problems.push({ id, reason: s.lastError ?? "", kind: "stuck" });
    else if (!s.sentAt && s.uncertain) problems.push({ id, reason: s.lastError ?? "Yanıt alınamadı", kind: "uncertain" });
    else if (!s.sentAt && s.lastError) problems.push({ id, reason: s.lastError, kind: "retrying" });
    else if (s.sentAt && !s.cancelledAt && s.byHand) problems.push({ id, reason: `mağazada ${undoneOnStore(s.byHand)}${s.lastError ? `; ${s.lastError}` : ""}`, kind: "byHand" });
    else if (s.sentAt && !s.cancelledAt && (s.cancelTries ?? 0) > 0) problems.push({ id, reason: s.lastError ?? "", kind: "cancel" });
    else if (s.sentAt && !s.cancelledAt && s.unlisted) problems.push({ id, reason: `mağazada "${s.unlisted}" durumunda`, kind: "unlisted" });
  }
  let host: string | undefined;
  try {
    host = env.sentosUrl ? new URL(env.sentosUrl).host : undefined;
  } catch {
    host = undefined;
  }
  return {
    configured,
    host,
    connection,
    push: env.sentosPush,
    storeKey: Boolean(storeClient()),
    channel: channelId ? { id: channelId, name: conn.channels.find((ch) => ch.id === channelId)?.name, fromSettings: Boolean(env.sentosChannelId) } : undefined,
    since: env.sentosPush ? state.since : undefined,
    sent: entries.filter(([, s]) => s.sentAt).length,
    cancelled: entries.filter(([, s]) => s.cancelledAt).length,
    problems: problems.slice(0, 20),
    lastRun: state.lastRun,
    stateError,
  };
}

/** Test hook. */
export const resetSentosState = () => {
  client = null;
  running = false;
  conn.state = "unknown";
  conn.at = 0;
  conn.ttl = 0;
  conn.channels = [];
  conn.warehouseId = undefined;
};
