/**
 * What the owner panel's dashboard views show, computed from the same rows as the order list (the site's order log,
 * with the store's live status when a key can read). Pure functions (unit-tested): the pages load the data, these
 * shape it, the client views only draw it.
 */
import { addDays, istanbulDay, paymentUnconfirmed, shortLines, totals, type PaidState, type PeriodFigures, type Row } from "./adminView";
import type { PaymentMethod } from "./types";

/** One order as the dashboard views draw it (no address, e-mail or phone: those stay on the order page). */
export interface DashOrder {
  id: string;
  number: string;
  createdAt: string;
  /** Istanbul calendar day (YYYY-MM-DD). */
  day: string;
  customer: string;
  city: string;
  total: number;
  payment: PaymentMethod;
  status: string;
  from: "store" | "log";
  paid?: PaidState;
  /** "CR2032 ×2 kart, AG13 ×1 (2 kartlık paket)" */
  lines: string;
  /** A card order whose payment the store has not confirmed (see paymentUnconfirmed). */
  attention: boolean;
}

export const toDashOrder = (r: Row): DashOrder => ({
  id: r.rec.id,
  number: r.rec.number,
  createdAt: r.rec.createdAt,
  day: istanbulDay(r.rec.createdAt),
  customer: r.rec.customer.name,
  city: r.rec.address.city,
  total: r.rec.totals.total,
  payment: r.rec.payment,
  status: r.status,
  from: r.from,
  paid: r.paid,
  lines: shortLines(r.rec),
  attention: paymentUnconfirmed(r),
});

/** Orders and revenue of the Istanbul calendar days from..to (inclusive); revenue follows the list's rule (see totals). */
export function periodFigures(rows: Row[], from: string, to: string): PeriodFigures {
  const t = totals(rows.filter((r) => {
    const d = istanbulDay(r.rec.createdAt);
    return d >= from && d <= to;
  }));
  return { from, to, count: t.count, revenue: t.revenue };
}

export interface DayBar {
  day: string;
  count: number;
  revenue: number;
}

/** One bar per Istanbul calendar day, oldest first, the last one is `today`. */
export function dailyBars(rows: Row[], today: string, days = 7): DayBar[] {
  return Array.from({ length: days }, (_, i) => {
    const day = addDays(today, i - (days - 1));
    const p = periodFigures(rows, day, day);
    return { day, count: p.count, revenue: p.revenue };
  });
}

const CLOSED = new Set(["cancelled", "refunded", "failed"]);
/** Not completed and not cancelled / refunded / failed: the owner still has a step to take (or the customer, for a payment). */
export const isOpenStatus = (s: string) => !CLOSED.has(s) && s !== "completed";
const OPEN = isOpenStatus;

export type NextTaskKind = "ship" | "transfer" | "card";
export interface NextTask {
  kind: NextTaskKind;
  order: DashOrder;
  /** Whole days since the order was placed (0 = today). */
  waitingDays: number;
  /** How many orders are waiting for the same kind of step (this one included). */
  queue: number;
}

/**
 * True when the row's status was read from the store just now. A logged status is the one the order had when it was
 * placed and is never updated (an order logged "Hazırlanıyor" stays so after it ships), so every figure that claims
 * what is still open or already done uses current rows only: without a store key there are none.
 */
export const isCurrent = (r: Row) => r.from === "store";

/**
 * The one thing to do next, oldest first: a parcel to ship ("Hazırlanıyor"), then a bank transfer to confirm
 * (a "Beklemede" havale; a card or COD order on hold falls through), then a card payment nobody has confirmed.
 * Current rows only (see isCurrent). Undefined when nothing waits or no status is current.
 */
export function nextTask(rows: Row[], now: Date = new Date()): NextTask | undefined {
  const today = istanbulDay(now.toISOString());
  const current = rows.filter(isCurrent);
  const pick = (kind: NextTaskKind, match: (r: Row) => boolean): NextTask | undefined => {
    const list = current.filter(match);
    if (!list.length) return undefined;
    const oldest = list.reduce((a, b) => (b.rec.createdAt < a.rec.createdAt ? b : a));
    const order = toDashOrder(oldest);
    const waitingDays = Math.max(0, Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${order.day}T00:00:00Z`)) / 86_400_000));
    return { kind, order, waitingDays, queue: list.length };
  };
  return (
    pick("ship", (r) => r.status === "processing") ??
    pick("transfer", (r) => r.status === "on-hold" && r.rec.payment === "bacs") ??
    pick("card", paymentUnconfirmed)
  );
}

export interface StatusMix {
  /** Tamamlandı */
  completed: number;
  /** Hazırlanıyor + Beklemede (and any custom open status): the owner still has a step to take. */
  active: number;
  /** Ödeme bekleniyor */
  waiting: number;
  /** İptal, iade, başarısız: not part of the gauge. */
  closed: number;
  /** completed + active + waiting */
  total: number;
}

export function statusMix(rows: Row[]): StatusMix {
  let completed = 0;
  let active = 0;
  let waiting = 0;
  let closed = 0;
  for (const r of rows) {
    if (CLOSED.has(r.status)) closed++;
    else if (r.status === "completed") completed++;
    else if (r.status === "pending") waiting++;
    else active++;
  }
  return { completed, active, waiting, closed, total: completed + active + waiting };
}

export interface OverviewData {
  today: string;
  periods: { today: PeriodFigures; week: PeriodFigures; month: PeriodFigures; prevWeek: PeriodFigures };
  bars: DayBar[];
  /** toShip/onHold/cardUnconfirmed follow the order list (logged statuses included); open counts current rows only. */
  tasks: { toShip: number; onHold: number; cardUnconfirmed: number; open: number };
  next?: NextTask;
  latest: DashOrder[];
  /** The last 30 days (today included), current rows only. */
  mix: StatusMix;
}

/** `rows` newest first (as orderRecords returns them). */
export function buildOverview(rows: Row[], now: Date = new Date(), latest = 6): OverviewData {
  const today = istanbulDay(now.toISOString());
  const monthFrom = addDays(today, -29);
  return {
    today,
    periods: {
      today: periodFigures(rows, today, today),
      week: periodFigures(rows, addDays(today, -6), today),
      month: periodFigures(rows, monthFrom, today),
      prevWeek: periodFigures(rows, addDays(today, -13), addDays(today, -7)),
    },
    bars: dailyBars(rows, today, 7),
    tasks: {
      toShip: rows.filter((r) => r.status === "processing").length,
      onHold: rows.filter((r) => r.status === "on-hold").length,
      cardUnconfirmed: rows.filter(paymentUnconfirmed).length,
      open: rows.filter((r) => isCurrent(r) && OPEN(r.status)).length,
    },
    next: nextTask(rows, now),
    latest: rows.slice(0, latest).map(toDashOrder),
    mix: statusMix(rows.filter((r) => {
      if (!isCurrent(r)) return false;
      const d = istanbulDay(r.rec.createdAt);
      return d >= monthFrom && d <= today;
    })),
  };
}

/** The order board's columns, in the order an order moves through them. Unknown (custom) statuses wait in "on-hold". */
export type BoardColumnId = "pending" | "on-hold" | "processing" | "completed" | "closed";
export const BOARD_COLUMNS: { id: BoardColumnId; label: string; hint: string }[] = [
  { id: "pending", label: "Ödeme bekleniyor", hint: "Kart ödemesi mağazanın sayfasında" },
  { id: "on-hold", label: "Beklemede", hint: "Havale ya da onay bekliyor" },
  { id: "processing", label: "Kargolanacak", hint: "Paketlenip kargoya verilecek" },
  { id: "completed", label: "Tamamlandı", hint: "Son 30 gün" },
  { id: "closed", label: "İptal / iade", hint: "Son 30 gün" },
];

export const boardColumn = (status: string): BoardColumnId =>
  CLOSED.has(status) ? "closed" : status === "completed" ? "completed" : status === "processing" ? "processing" : status === "pending" ? "pending" : "on-hold";

/** How far along an order is, 0..1, for the card's bar. */
export const boardProgress: Record<BoardColumnId, number> = { pending: 0.15, "on-hold": 0.4, processing: 0.7, completed: 1, closed: 0 };

/**
 * Every order from the last 30 days, plus older ones the store says are still open. Newest first. An older order
 * whose status is only logged is left out: its logged "open" status says nothing about today.
 */
export function boardOrders(rows: Row[], now: Date = new Date()): DashOrder[] {
  const from = addDays(istanbulDay(now.toISOString()), -29);
  return rows.filter((r) => istanbulDay(r.rec.createdAt) >= from || (isCurrent(r) && OPEN(r.status))).map(toDashOrder);
}

export type NoticeTone = "blue" | "orange" | "amber" | "violet" | "red";
export interface PanelNotice {
  /** Changes when the figure changes, so a new figure shows as unread again. */
  id: string;
  tone: NoticeTone;
  title: string;
  detail: string;
  href: string;
}

/** Order figures here come from current rows only (see isCurrent): the bell must not nag about a year-old logged status. */
export interface NoticeInput {
  toShip: number;
  /** Havale (bacs) orders on hold. */
  onHold: number;
  cardUnconfirmed: number;
  /** The store's latest answer was used (not the bundled data, not a last good answer kept through a failure). */
  storeLive: boolean;
  /** Store Maxycell products no site SKU claimed; skuIssues are a subset of these. */
  unmatchedStore: number;
  skuIssues: number;
  /**
   * Newest order id in each group. Part of the notice id, so a new order shows as unread even when the count is back
   * at a figure the owner has already seen (3 to ship, one ships, a new one comes: 3 again).
   */
  newest?: { ship?: string; hold?: string; card?: string };
}

/** The bell's list: only things that need the owner, in the order they should be done. */
export function buildNotices(n: NoticeInput): PanelNotice[] {
  const out: PanelNotice[] = [];
  const key = (kind: string, count: number, newest?: string) => (newest ? `${kind}:${count}:${newest}` : `${kind}:${count}`);
  if (n.toShip) out.push({ id: key("ship", n.toShip, n.newest?.ship), tone: "blue", title: `${n.toShip} sipariş kargolanacak`, detail: "Hazırlanıyor: paketleyip kargoya verin.", href: "/yonetim/siparisler?durum=processing" });
  if (n.onHold) out.push({ id: key("hold", n.onHold, n.newest?.hold), tone: "orange", title: `${n.onHold} havale bekliyor`, detail: "Para hesaba geçince 'Havale alındı' deyin.", href: "/yonetim/siparisler?durum=on-hold" });
  if (n.cardUnconfirmed) out.push({ id: key("card", n.cardUnconfirmed, n.newest?.card), tone: "amber", title: `${n.cardUnconfirmed} kart ödemesi doğrulanmadı`, detail: "Mağazada ödemenin alınıp alınmadığına bakın.", href: "/yonetim/siparisler?odeme=card" });
  if (!n.storeLive) out.push({ id: "store:down", tone: "red", title: "Mağazaya ulaşılamıyor", detail: "Fiyat ve stok teknokalite'den okunamadı.", href: "/yonetim/akis" });
  // skuIssues are store products that stayed unclaimed, so they are already among unmatchedStore: count them once.
  if (n.storeLive && n.unmatchedStore > 0)
    out.push({ id: `bind:${n.unmatchedStore}:${n.skuIssues}`, tone: "violet", title: `${n.unmatchedStore} mağaza ürünü bağlanmadı`, detail: "Mağazada var, sitede satışa çıkmıyor.", href: "/yonetim/fiyat" });
  return out;
}

/** Revenue of dashboard orders, by the list's rule (see totals): processing / completed, or a card payment the store confirmed. */
export function dashRevenue(orders: DashOrder[]): number {
  const sum = orders
    .filter((o) => !CLOSED.has(o.status) && (o.status === "processing" || o.status === "completed" || o.paid === "paid"))
    .reduce((s, o) => s + o.total, 0);
  return Math.round(sum * 100) / 100;
}
