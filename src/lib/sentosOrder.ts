/**
 * Which site orders go to Sentos, and how a store order reads as a Sentos order. Pure: the calls and the state file
 * live in sentos.ts, so these rules can be tested on their own.
 *
 * Why the order is read back from the store (WOO_ADMIN_KEY) and not from the site's own log: the store holds what
 * Sentos knows about — its SKUs (KD-MAXY-…, the same codes Sentos pushes to the store), the price charged and the
 * current status (a card or bank transfer order only counts once it is paid).
 */
import { buyerNote, createdAtOf, paymentOf, type WooImportOrder } from "./orderImport";
import type { SentosAddress, SentosOrderPost } from "./sentosClient";

/** The sales channel this site's orders are filed under in Sentos. */
export const SENTOS_CHANNEL = { name: "Maxycell", url: "https://www.maxycell.com.tr", payment_method: "Kapıda ödeme / Havale / Kart", order_prefix: "MXY-", note: "maxycell.com.tr sitesinin siparişleri (teknokalite üzerinden)" };

/** Store statuses that make an order real: paid (card, transfer) or accepted cash on delivery. */
export const SEND_STATUSES = new Set(["processing", "completed"]);
/** Store statuses that undo an order already sent: Sentos cancels it and puts the stock back. */
export const UNDO_STATUSES = new Set(["cancelled", "refunded", "failed", "trash"]);
/** Orders older than this are not sent any more (a forgotten order should not surface in Sentos weeks later). */
export const SEND_WINDOW_DAYS = 30;
/** A definite refusal (Sentos said no to the content) is tried this many times, then left to the owner. Outages never count. */
export const MAX_TRIES = 3;
/**
 * Sent orders the store's list left out are read one by one; at most this many a run, least recently read first, the
 * rest wait for the next run.
 */
export const LOOKUPS_PER_RUN = 10;
/** An order flagged `unlisted` is read again at most this often, so a later trash or deletion still reaches Sentos. */
export const UNLISTED_RECHECK_MS = 24 * 3_600_000;

export interface SentState {
  /** Sentos order id; missing when Sentos said "already exists" or answered without an id. */
  sentosId?: number;
  sentAt?: string;
  cancelledAt?: string;
  /** Definite refusals of the order itself (never outages). */
  tries?: number;
  /** Definite refusals of the cancellation. */
  cancelTries?: number;
  /** A send was started and its answer never arrived (timeout, outage, crash): Sentos may already have it. */
  uncertain?: boolean;
  /**
   * The store status seen when the order list left this sent order out and a one-by-one read found it in a status the
   * site does not know (a plugin's own, e.g. "shipped"). Not cancelled, shown to the owner, and read again at most once
   * every UNLISTED_RECHECK_MS (from lookedAt), so a later trash or deletion is still carried over.
   */
  unlisted?: string;
  /**
   * The store's word (deleted, trash, cancelled, …) on a sent order whose cancellation cannot be done in Sentos
   * automatically (no Sentos id, or refused MAX_TRIES times). Not read one by one again: shown to the owner instead.
   */
  byHand?: string;
  /** The last one-by-one store read of this order, answered or not: reads go least recently read first. */
  lookedAt?: string;
  lastError?: string;
  lastTry?: string;
}

export interface SyncState {
  v: 1;
  channelId?: number;
  /** When sending was (last) switched on: older orders are never sent (they reached Sentos through the store already, if at all). */
  since?: string;
  /** Seen switched off after having been on: switching on again starts a new `since` instead of sending the off period. */
  pausedAt?: string;
  orders: Record<string, SentState>;
  /** The last run, for the panel: when and what it said (counts only). */
  lastRun?: { at: string; message: string; ok: boolean };
}

export const emptyState = (): SyncState => ({ v: 1, orders: {} });

const num = (v: unknown) => {
  const n = typeof v === "number" ? v : Number.parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};
const round = (n: number) => Math.round(n * 100) / 100;

/** "2026-11-20T09:15:00.000Z" → "2026-11-20 12:15:00" (Türkiye, the format Sentos asks for). */
export function istanbulDateTime(iso: string): string {
  const d = new Date(Date.parse(iso) + 3 * 3_600_000);
  return d.toISOString().slice(0, 19).replace("T", " ");
}

/** Sentos wants 11–13 characters: 05xx… stays, +90 / 90 prefixes are folded to 0. */
export function sentosPhone(raw: string | undefined): string | undefined {
  let d = (raw ?? "").replace(/\D/g, "");
  if (d.startsWith("90") && d.length === 12) d = `0${d.slice(2)}`;
  if (d.length === 10 && d.startsWith("5")) d = `0${d}`;
  return d.length >= 11 && d.length <= 13 ? d : undefined;
}

/** The site's payment choices in Sentos's enum (POST /orders payment_method). */
export function sentosPayment(o: WooImportOrder): string {
  switch (paymentOf(o)) {
    case "cod":
      return "CASH_ON_DELIVERY";
    case "cod_card":
      return "CREDIT_CARD_ON_DELIVERY";
    case "bacs":
      return "MONEY_ORDER";
    default:
      return "CREDIT_CARD";
  }
}

export type BuildResult = { ok: true; body: SentosOrderPost } | { ok: false; reason: string };

/** One store order as a Sentos order. Refuses (with a reason for the panel) rather than sending something incomplete. */
export function sentosOrderFrom(o: WooImportOrder, channelId: number, warehouseId: number, provinceName: (code: string) => string = (c) => c): BuildResult {
  const created = createdAtOf(o);
  if (!created) return { ok: false, reason: "sipariş tarihi yok" };
  const b = o.billing ?? {};
  const s = o.shipping ?? {};
  const name = `${b.first_name ?? ""} ${b.last_name ?? ""}`.trim();
  const shipName = `${s.first_name ?? ""} ${s.last_name ?? ""}`.trim() || name;
  const phone = sentosPhone(b.phone);
  if (!name) return { ok: false, reason: "müşteri adı yok" };
  if (!b.email) return { ok: false, reason: "müşteri e-postası yok" };
  if (!phone) return { ok: false, reason: "telefon numarası okunamadı" };
  const state = s.state || b.state || "";
  const address = (src: typeof b, who: string): SentosAddress => ({
    name: who,
    phone,
    address: src.address_1 || b.address_1 || "",
    country: "Türkiye",
    city: state ? provinceName(state) : "",
    district: src.city || b.city || "",
    zipCode: src.postcode || b.postcode || undefined,
  });
  const ship = address(s, shipName);
  if (!ship.address || !ship.city || !ship.district) return { ok: false, reason: "adres eksik (il/ilçe/adres)" };
  const items = o.line_items ?? [];
  if (!items.length) return { ok: false, reason: "siparişte ürün yok" };
  const lines = items.map((li) => {
    const qty = Math.max(1, Math.round(num(li.quantity)));
    // Gross unit price as charged (line total + its tax), so the Sentos total matches what the customer paid.
    const gross = num(li.total) + num(li.total_tax);
    const unit = round(gross > 0 ? gross / qty : num(li.price));
    return { warehouse_id: warehouseId, quantity: qty, price: unit, product_id: null, sku: li.sku || undefined, name: li.name || undefined };
  });
  const missingSku = lines.filter((l) => !l.sku).length;
  if (missingSku) return { ok: false, reason: `${missingSku} üründe mağaza stok kodu (SKU) yok` };
  const own = buyerNote(o.customer_note);
  return {
    ok: true,
    body: {
      order_id: `maxycell-${o.id}`,
      order_code: `${SENTOS_CHANNEL.order_prefix}${o.number || o.id}`,
      status: 1,
      channel_id: channelId,
      order_date: istanbulDateTime(created),
      currency: "TL",
      payment_method: sentosPayment(o),
      // Gross like the lines: the store keeps shipping and fee tax apart when it calculates KDV.
      shipping_total: round(num(o.shipping_total) + num(o.shipping_tax)),
      service_fee: round((o.fee_lines ?? []).reduce((sum, f) => sum + num(f.total) + num(f.total_tax), 0)),
      note: [own, `teknokalite sipariş #${o.number || o.id}`].filter(Boolean).join(" · ").slice(0, 500),
      customer: { name, mail_address: b.email, phone },
      invoice_address: address(b, name),
      shipment_address: ship,
      lines,
    },
  };
}

export interface SyncPlan {
  /** Paid or accepted orders not in Sentos yet, oldest first. */
  send: WooImportOrder[];
  /** Orders in Sentos whose store order was cancelled/refunded/trashed/deleted since. */
  undo: { wooId: string; sentosId: number; status: string }[];
  /**
   * Waiting for the owner: cancelled on the store but not cancellable in Sentos automatically (no Sentos id, or refused
   * too often). runSync remembers them (`byHand`), so one the list leaves out is not read again every run.
   */
  undoByHand: { wooId: string; status: string }[];
  /** Refused MAX_TRIES times: waiting for the owner. */
  stuck: string[];
  /**
   * Sent orders the store's list left out and not read one by one this run, least recently read first (never read
   * first): runSync reads the first LOOKUPS_PER_RUN.
   */
  lookup: string[];
  /** Read one by one and still on the store, in a status the site does not know: not cancelled, flagged for the owner. */
  unlisted: { wooId: string; status: string }[];
  /**
   * Flags to drop: an `unlisted` order back in the store's list or found undone by a later read, a `byHand` one back in
   * the list in a live status. The list (or the cancellation) takes over again.
   */
  unflag: string[];
}

/** A one-by-one store read of an order: the store's "no such order" answer, or the order's status. */
export type OrderLookup = "gone" | { status: string };

/**
 * What a run should do, given the store's view of the site's recent orders. `since` (when sending was switched on)
 * keeps older orders out: they already reached Sentos through the store connection, if at all. `openIds` are orders in
 * Sentos that could still be cancelled.
 *
 * An open order missing from the list is NOT taken as deleted: the list (status=any) leaves out every status
 * registered with exclude_from_search, which is trash but can also be a plugin's own (a cargo plugin's "shipped"), and
 * cancelling a shipped order in Sentos would put its stock back. Only `looked` (one-by-one reads) decides: the store's
 * "no such order" or an undo status cancels it, any other status flags it for the owner, no read yet = `lookup`.
 * Reads go least recently read first (`lookedAt`), so an order whose read always fails cannot hold the first slot. A
 * `byHand` order is not read again (nothing to do automatically); an `unlisted` one once every UNLISTED_RECHECK_MS.
 */
export function planSync(store: WooImportOrder[], state: SyncState, since: number, now: number, openIds: string[] = [], looked?: ReadonlyMap<string, OrderLookup>): SyncPlan {
  const plan: SyncPlan = { send: [], undo: [], undoByHand: [], stuck: [], lookup: [], unlisted: [], unflag: [] };
  const undo = (id: string, status: string) => {
    const s = state.orders[id];
    if (!s?.sentAt || s.cancelledAt) return;
    if (s.sentosId && (s.cancelTries ?? 0) < MAX_TRIES) plan.undo.push({ wooId: id, sentosId: s.sentosId, status });
    else plan.undoByHand.push({ wooId: id, status });
  };
  const seen = new Set<string>();
  for (const o of store) {
    const id = String(o.id);
    seen.add(id);
    const s = state.orders[id];
    const created = Date.parse(createdAtOf(o) ?? "");
    if (s?.sentAt) {
      const undone = UNDO_STATUSES.has(o.status);
      if (s.unlisted || (s.byHand && !undone)) plan.unflag.push(id);
      if (undone) undo(id, o.status);
      continue;
    }
    if (!SEND_STATUSES.has(o.status)) continue;
    if (!Number.isFinite(created) || created < since || now - created > SEND_WINDOW_DAYS * 86_400_000) continue;
    if ((s?.tries ?? 0) >= MAX_TRIES) {
      plan.stuck.push(id);
      continue;
    }
    plan.send.push(o);
  }
  for (const id of openIds) {
    const s = state.orders[id];
    // Waiting for the owner's hand in Sentos: a read could not change that.
    if (seen.has(id) || !s?.sentAt || s.cancelledAt || s.byHand) continue;
    // Flagged for the owner: read again once a day, not every run (no lookedAt yet = due).
    if (s.unlisted && now - Date.parse(s.lookedAt ?? "") < UNLISTED_RECHECK_MS) continue;
    const r = looked?.get(id);
    if (!r) plan.lookup.push(id);
    else if (r === "gone" || UNDO_STATUSES.has(r.status)) {
      if (s.unlisted) plan.unflag.push(id);
      undo(id, r === "gone" ? "deleted" : r.status);
    } else {
      // The slug goes to the state file and the panel: a plugin's status name, kept short and plain.
      plan.unlisted.push({ wooId: id, status: r.status.replace(/[^\w-]/g, "").slice(0, 40) || "?" });
    }
  }
  const lastRead = (id: string) => Date.parse(state.orders[id]?.lookedAt ?? "") || 0;
  plan.lookup.sort((a, b) => lastRead(a) - lastRead(b));
  plan.send.sort((a, b) => (createdAtOf(a) ?? "").localeCompare(createdAtOf(b) ?? ""));
  return plan;
}
