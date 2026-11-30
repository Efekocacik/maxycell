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
export const statusTone = (s: string): "blue" | "green" | "red" | "amber" | "plain" =>
  s === "processing" ? "blue" : s === "completed" ? "green" : ["cancelled", "failed", "refunded"].includes(s) ? "red" : ["pending", "on-hold"].includes(s) ? "amber" : "plain";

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
      const model = l.name.replace(/^Maxycell\s+/i, "").split(/\s+[–-]\s+|\s+\(/)[0].trim();
      return `${model} ×${l.qty}${l.cards > 1 ? ` (${l.cards}'li paket)` : " kart"}`;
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
