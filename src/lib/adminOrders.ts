import "server-only";
import { audit } from "./adminAudit";
import { ACTION_LABEL, paymentFromGateway, planAction, type ActionInput } from "./adminActions";
import { readOrderLog, type OrderLogRecord } from "./orderLog";
import { storeCapability, storeRead, storeWrite } from "./wooAdmin";
import type { WooAdminNote, WooAdminOrder } from "./wooAdminClient";

/** The order log, newest first. */
export async function orderRecords(): Promise<OrderLogRecord[]> {
  return (await readOrderLog()).reverse();
}

export async function findOrderRecord(id: string): Promise<OrderLogRecord | undefined> {
  // The newest line wins if an id was ever logged twice.
  return (await orderRecords()).find((r) => r.id === id);
}

/** Live store data for many orders (one request per 100), cached for a minute so paging and filtering stay cheap. */
const liveCache = new Map<string, { at: number; order: WooAdminOrder }>();
export async function liveOrders(ids: string[]): Promise<Map<string, WooAdminOrder> | undefined> {
  if (!storeCapability().configured) return undefined;
  const now = Date.now();
  const missing = ids.filter((id) => {
    const hit = liveCache.get(id);
    return !hit || now - hit.at > 60_000;
  });
  if (missing.length) {
    const rows = await storeRead((c) => c.listOrders(missing));
    if (!rows) return undefined;
    for (const o of rows) liveCache.set(String(o.id), { at: now, order: o });
    if (liveCache.size > 5000) for (const k of [...liveCache.keys()].slice(0, liveCache.size - 5000)) liveCache.delete(k);
  }
  const out = new Map<string, WooAdminOrder>();
  for (const id of ids) {
    const hit = liveCache.get(id);
    if (hit) out.set(id, hit.order);
  }
  return out;
}

export const forgetLive = (id: string) => liveCache.delete(id);

export interface ActionOutcome {
  status: number;
  ok: boolean;
  message: string;
  newStatus?: string;
}

/** Answers already given, by request id (10 minutes): a double click or a retried request never acts twice. */
const done = new Map<string, { at: number; outcome: ActionOutcome }>();
/** One action per order at a time inside this process. */
const locks = new Map<string, Promise<unknown>>();

async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(key) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  const tail = run.catch(() => undefined);
  locks.set(key, tail);
  try {
    return await run;
  } finally {
    if (locks.get(key) === tail) locks.delete(key);
  }
}

/**
 * Runs one owner action against the store: re-reads the order, refuses when its status changed since the page was
 * loaded, then (for "Kargoya verildi") adds the customer note, changes the status and leaves a private note. Every
 * outcome is written to the audit log.
 */
export async function executeAction(input: ActionInput, who: string, ip?: string): Promise<ActionOutcome> {
  const now = Date.now();
  for (const [k, v] of done) if (now - v.at > 600_000) done.delete(k);
  const key = `${who}:${input.requestId}`;
  const seen = done.get(key);
  if (seen) return seen.outcome;

  return withLock(input.orderId, async () => {
    const again = done.get(key);
    if (again) return again.outcome;
    const outcome = await act(input, who);
    // Only a success is replayed (a double click must not ship twice). A refusal or a store error is not kept: the
    // owner is told to try again, and pressing the same button again must really try again.
    if (outcome.ok) done.set(key, { at: Date.now(), outcome });
    await audit({ who, action: input.action, order: input.orderId, result: outcome.ok ? "ok" : `refused:${outcome.status}`, detail: outcome.message, ip });
    return outcome;
  });
}

async function act(input: ActionInput, who: string): Promise<ActionOutcome> {
  const cap = storeCapability();
  if (!cap.write) {
    return { status: 403, ok: false, message: cap.writeDenied ? "Mağaza anahtarı yalnızca okuma izinli; işlem yapılamaz." : "Butonlar kapalı: mağaza anahtarı (Okuma/Yazma) ve WOO_ADMIN_WRITE=1 gerekir." };
  }
  const record = await findOrderRecord(input.orderId);
  if (!record) return { status: 404, ok: false, message: "Bu sipariş sitenin kayıtlarında yok." };
  const current = await storeRead((c) => c.getOrder(input.orderId));
  if (!current) return { status: 502, ok: false, message: "Sipariş mağazadan okunamadı; birazdan tekrar deneyin." };
  const payment = paymentFromGateway(current.payment_method, record.payment);
  const planned = planAction(input, { status: current.status, payment }, who);
  if (!planned.ok) return { status: planned.code === "stale" ? 409 : 422, ok: false, message: planned.message };
  const { plan } = planned;

  let customerNoted = false;
  if (plan.customerNote) {
    // Idempotent across retries: a note carrying this tracking number is not added twice.
    const notes = await storeRead((c) => c.listNotes(input.orderId));
    if (!notes) return { status: 502, ok: false, message: "Sipariş notları okunamadı; hiçbir şey değiştirilmedi. Tekrar deneyin." };
    const already = notes.some((n: WooAdminNote) => n.customer_note && input.tracking && n.note.includes(input.tracking));
    if (!already) {
      const note = await storeWrite((c) => c.addNote(input.orderId, plan.customerNote!, true));
      if (!note.ok) return { status: note.denied ? 403 : 502, ok: false, message: note.message };
      customerNoted = true;
    }
  }

  const updated = await storeWrite((c) => c.setStatus(input.orderId, plan.targetStatus));
  forgetLive(input.orderId);
  if (!updated.ok) {
    const partial = customerNoted ? " Müşteriye kargo notu gönderildi, ancak durum değişmedi: tekrar deneyin (not ikinci kez gönderilmez)." : "";
    return { status: updated.denied ? 403 : 502, ok: false, message: updated.message + partial };
  }
  // History only: a failed private note never undoes the change.
  const priv = await storeWrite((c) => c.addNote(input.orderId, plan.privateNote, false));
  if (!priv.ok) console.error("[yonetim] private note failed for order", input.orderId);
  return { status: 200, ok: true, message: `${ACTION_LABEL[input.action]}: tamam (durum: ${updated.value.status}).`, newStatus: updated.value.status };
}

/** Test hook. */
export const resetActionState = () => {
  done.clear();
  locks.clear();
  liveCache.clear();
};
