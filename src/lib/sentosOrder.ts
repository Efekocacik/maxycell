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
  /** Cancelled on the store but cannot be cancelled in Sentos automatically (no Sentos id, or refused too often). */
  undoByHand: string[];
  /** Refused MAX_TRIES times: waiting for the owner. */
  stuck: string[];
}

/**
 * What a run should do, given the store's view of the site's recent orders. `since` (when sending was switched on)
 * keeps older orders out: they already reached Sentos through the store connection, if at all. `openIds` are orders in
 * Sentos that could still be cancelled: one the store no longer returns was trashed or deleted there.
 */
export function planSync(store: WooImportOrder[], state: SyncState, since: number, now: number, openIds: string[] = []): SyncPlan {
  const plan: SyncPlan = { send: [], undo: [], undoByHand: [], stuck: [] };
  const undo = (id: string, status: string) => {
    const s = state.orders[id];
    if (!s?.sentAt || s.cancelledAt) return;
    if (s.sentosId && (s.cancelTries ?? 0) < MAX_TRIES) plan.undo.push({ wooId: id, sentosId: s.sentosId, status });
    else plan.undoByHand.push(id);
  };
  const seen = new Set<string>();
  for (const o of store) {
    const id = String(o.id);
    seen.add(id);
    const s = state.orders[id];
    const created = Date.parse(createdAtOf(o) ?? "");
    if (s?.sentAt) {
      if (UNDO_STATUSES.has(o.status)) undo(id, o.status);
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
  for (const id of openIds) if (!seen.has(id)) undo(id, "trash");
  plan.send.sort((a, b) => (createdAtOf(a) ?? "").localeCompare(createdAtOf(b) ?? ""));
  return plan;
}
