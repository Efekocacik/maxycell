/**
 * How the owner screen labels, filters and sums orders. Pure functions (unit-tested); the pages pass in the order log
 * and, when a store key can read, the live store data.
 */
import type { OrderLogRecord } from "./orderLog";
import type { PaymentMethod } from "./types";

export interface LiveFacts {
  status: string;
  date_paid?: string | null;
  payment_method_title?: string;
  transaction_id?: string;
}

export const STATUS_LABEL: Record<string, string> = {
  pending: "Ödeme bekleniyor",
  processing: "Hazırlanıyor",
  "on-hold": "Beklemede",
  completed: "Tamamlandı",
  cancelled: "İptal edildi",
  refunded: "İade edildi",
  failed: "Başarısız",
};
/** Unknown (custom) statuses are shown exactly as the store names them. */
export const statusLabel = (s: string) => STATUS_LABEL[s] ?? s;
/**
 * One colour per status, so the owner reads the list by colour: amber = waiting for money, orange = waiting for a
 * transfer/decision, blue = to pack and ship, green = done, grey = cancelled, violet = refunded, red = failed.
 * Any other (custom) status gets its own striped "other" badge with the store's slug, never a misleading colour.
 */
export type StatusTone = "pending" | "hold" | "processing" | "completed" | "cancelled" | "refunded" | "failed" | "other";
const TONES: Record<string, StatusTone> = { pending: "pending", "on-hold": "hold", processing: "processing", completed: "completed", cancelled: "cancelled", refunded: "refunded", failed: "failed" };
export const statusTone = (s: string): StatusTone => TONES[s] ?? "other";

export const PAYMENT_LABEL: Record<PaymentMethod, string> = { cod: "Kapıda nakit", cod_card: "Kapıda kart", card: "Kart", bacs: "Havale" };
export const PAYMENT_FILTERS: { id: PaymentMethod; label: string }[] = [
  { id: "cod", label: "Kapıda nakit" },
  { id: "cod_card", label: "Kapıda kart" },
  { id: "card", label: "Kart" },
  { id: "bacs", label: "Havale" },
];

/** "CR2032 ×2 kart, AG13 ×1" */
export const shortLines = (r: Pick<OrderLogRecord, "lines">) =>
  r.lines
    .map((l) => {
      // "Maxycell CR2032 3V Lityum Pil · 3 kart (18 adet)" -> "CR2032 3V Lityum Pil": the count is said once, below.
      const model = l.name.replace(/^Maxycell\s+/i, "").split(/\s+[–·-]\s+|\s+\(/)[0].trim();
      return `${model} ×${l.qty}${l.cards > 1 ? ` (${l.cards} kartlık paket)` : " kart"}`;
    })
    .join(", ");

export type PaidState = "paid" | "waiting" | "unknown";

/**
 * Card orders only: was the money taken? Known from the store (date_paid, or a status that only follows a payment);
 * without a store key a Store API card order is "unknown" (it is paid on the store's own page; the site never hears back).
 */
export function cardPaid(r: Pick<OrderLogRecord, "payment">, live?: LiveFacts): PaidState | undefined {
  if (r.payment !== "card") return undefined;
  if (!live) return "unknown";
  if (live.date_paid) return "paid";
  if (live.status === "processing" || live.status === "completed") return "paid";
  if (live.status === "pending" || live.status === "failed") return "waiting";
  return "unknown";
}

export interface Row {
  rec: OrderLogRecord;
  status: string;
  /** Where the status comes from: the live store, or the log (status at creation). */
  from: "store" | "log";
  paid?: PaidState;
}

export const toRows = (records: OrderLogRecord[], live?: Map<string, LiveFacts>): Row[] =>
  records.map((rec) => {
    const l = live?.get(rec.id);
    return { rec, status: l?.status ?? rec.status, from: l ? "store" : "log", paid: cardPaid(rec, l) };
  });

/** YYYY-MM-DD of an instant in Türkiye (the owner's calendar day). */
export const istanbulDay = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
};

export interface Filters {
  durum?: string;
  odeme?: string;
  from?: string;
  to?: string;
  q?: string;
  page: number;
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim().slice(0, 80) || undefined;
const day = (v: string | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

export function parseFilters(sp: Record<string, string | string[] | undefined>): Filters {
  const page = Math.max(1, Math.min(10_000, Math.floor(Number(one(sp.sayfa)) || 1)));
  const durum = one(sp.durum);
  const odeme = one(sp.odeme);
  return {
    durum: durum && /^[a-z0-9_-]{2,40}$/.test(durum) ? durum : undefined,
    odeme: odeme && odeme in PAYMENT_LABEL ? odeme : undefined,
    from: day(one(sp.from)),
    to: day(one(sp.to)),
    q: one(sp.q),
    page,
  };
}

const digits = (s: string) => s.replace(/\D/g, "");
const fold = (s: string) => s.toLocaleLowerCase("tr-TR").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i");

/** Every filter except the status (the status may need live data, see filterRows). */
export function prefilter(records: OrderLogRecord[], f: Filters): OrderLogRecord[] {
  return records.filter((r) => {
    if (f.odeme && r.payment !== f.odeme) return false;
    const d = istanbulDay(r.createdAt);
    if (f.from && d < f.from) return false;
    if (f.to && d > f.to) return false;
    if (f.q) {
      const q = f.q.replace(/^#/, "");
      const qd = digits(q);
      const hit =
        r.number === q ||
        r.id === q ||
        fold(r.customer.name).includes(fold(q)) ||
        (qd.length >= 4 && digits(r.customer.phone).includes(qd.replace(/^0/, ""))) ||
        (q.includes("@") && r.customer.email.toLowerCase().includes(q.toLowerCase()));
      if (!hit) return false;
    }
    return true;
  });
}

export const filterRows = (rows: Row[], f: Filters) => (f.durum ? rows.filter((r) => r.status === f.durum) : rows);

/** Revenue counts orders that are paid or being fulfilled: processing / completed, or a card payment the store confirmed. */
export function totals(rows: Row[]) {
  const counted = rows.filter((r) => !["cancelled", "refunded", "failed"].includes(r.status) && (r.status === "processing" || r.status === "completed" || r.paid === "paid"));
  const sum = counted.reduce((s, r) => s + r.rec.totals.total, 0);
  return { count: rows.length, revenue: Math.round(sum * 100) / 100, revenueOrders: counted.length };
}

export const PAGE_SIZE = 25;
export const paginate = <T,>(list: T[], page: number) => {
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const p = Math.min(page, pages);
  return { items: list.slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE), page: p, pages };
};

/** Store admin links (classic orders screen and the HPOS one; which applies depends on the store's settings). */
export const storeAdminLinks = (wooUrl: string | undefined, id: string) =>
  wooUrl && /^\d+$/.test(id)
    ? {
        classic: `${wooUrl}/wp-admin/post.php?post=${id}&action=edit`,
        hpos: `${wooUrl}/wp-admin/admin.php?page=wc-orders&action=edit&id=${id}`,
      }
    : undefined;

/** Statuses after which nothing is owed or shipped any more. */
const CLOSED = ["cancelled", "refunded", "failed", "completed"];

/**
 * A card order whose payment the store has not confirmed and that is still open: without a store key every card
 * order placed "pending" stays here (the site never hears back from the store's payment page), with a key only the
 * ones the store still has unpaid. Highlighted in the list and counted on the overview.
 */
export const paymentUnconfirmed = (r: Row) => r.rec.payment === "card" && r.paid !== "paid" && r.status !== "processing" && !CLOSED.includes(r.status);

/** YYYY-MM-DD plus n days (calendar arithmetic, no time zone involved). */
export const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export interface PeriodFigures {
  /** First Istanbul calendar day of the period (inclusive); the period ends today. */
  from: string;
  to: string;
  count: number;
  /** Same rule as the list's totals: processing / completed, or a card payment the store confirmed. */
  revenue: number;
}

export interface Overview {
  today: PeriodFigures;
  week: PeriodFigures;
  month: PeriodFigures;
  /** Card orders with no confirmed payment (see paymentUnconfirmed). */
  cardUnconfirmed: number;
  /** "Beklemede" (on-hold): a bank transfer the owner still has to see arrive. */
  onHold: number;
  /** "Hazırlanıyor" (processing): to pack and hand to the carrier. */
  toShip: number;
  /** The newest orders, newest first. */
  latest: Row[];
}

/**
 * The owner's overview, from the same rows the order list shows (log + live store status when a key reads).
 * Periods are Istanbul calendar days ending today: today, the last 7 days and the last 30 days (today included).
 * `rows` must be newest first (as orderRecords returns them).
 */
export function overview(rows: Row[], now: Date = new Date(), latest = 5): Overview {
  const today = istanbulDay(now.toISOString());
  const period = (days: number): PeriodFigures => {
    const from = addDays(today, -(days - 1));
    const inside = rows.filter((r) => {
      const d = istanbulDay(r.rec.createdAt);
      return d >= from && d <= today;
    });
    const t = totals(inside);
    return { from, to: today, count: t.count, revenue: t.revenue };
  };
  return {
    today: period(1),
    week: period(7),
    month: period(30),
    cardUnconfirmed: rows.filter(paymentUnconfirmed).length,
    onHold: rows.filter((r) => r.status === "on-hold").length,
    toShip: rows.filter((r) => r.status === "processing").length,
    latest: rows.slice(0, latest),
  };
}

export const ORDERS_PATH = "/yonetim/siparisler";

/** Query string of the order list (/yonetim/siparisler) for a set of filters; page 1 is left out. */
export function listHref(f: Partial<Filters>, page = 1): string {
  const p = new URLSearchParams();
  for (const k of ["durum", "odeme", "from", "to", "q"] as const) if (f[k]) p.set(k, f[k]!);
  if (page > 1) p.set("sayfa", String(page));
  const s = p.toString();
  return s ? `${ORDERS_PATH}?${s}` : ORDERS_PATH;
}

/** Filter keys of the order list: an old /yonetim?… bookmark carrying any of them is sent on to the list. */
export const LIST_KEYS = ["durum", "odeme", "from", "to", "q", "sayfa"] as const;
