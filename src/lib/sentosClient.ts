/**
 * Minimal Sentos REST client (https://<firma>.sentos.com.tr/api, documented at https://api.sentos.com.tr/).
 * Pure (no environment access) so it can be tested against a fake server; src/lib/sentos.ts wires it to SENTOS_*.
 *
 * Auth: HTTP Basic, user = API Key, password = API Secret (Sentos panel → Hesabım). Only ever over HTTPS to a
 * *.sentos.com.tr host (plain http only for a local test server).
 * Limits (per user, per minute): GET 2 with the same query, POST/PUT/DELETE 12; over the limit Sentos answers 429.
 */

/**
 * Sentos's error text may echo what was sent (customer name, e-mail, phone, address). It goes to the panel, the state
 * file and the platform log, so e-mail addresses and long digit runs are blanked and the length is capped.
 */
export const scrubDetail = (text: string) =>
  text
    .replace(/[^\s"'@<>]+@[^\s"'@<>]+/g, "…@…")
    .replace(/\+?\d[\d\s-]{6,}\d/g, "…")
    .slice(0, 300);

export class SentosError extends Error {
  readonly detail: string;
  constructor(readonly status: number, readonly path: string, detail: string) {
    const clean = scrubDetail(detail);
    super(`Sentos ${status} ${path}: ${clean}`);
    this.detail = clean;
  }
  /** Sentos said no to this request's content (a validation error): sending it again unchanged will not help. */
  get refused() {
    return this.status >= 400 && this.status < 500 && !this.denied && !this.rateLimited;
  }
  /** Wrong key/secret, or the API add-on is not enabled for this account. */
  get denied() {
    return this.status === 401 || this.status === 403;
  }
  get rateLimited() {
    return this.status === 429;
  }
}

export interface SentosChannel {
  id: number;
  name: string;
  url?: string;
  payment_method?: string;
  order_prefix?: string;
  note?: string;
}

export interface SentosWarehouse {
  id: number;
  name?: string;
}

export interface SentosAddress {
  name: string;
  phone: string;
  address: string;
  country: string;
  city: string;
  district: string;
  zipCode?: string;
}

export interface SentosOrderLine {
  warehouse_id: number;
  quantity: number;
  price: number;
  product_id: null;
  sku?: string;
  name?: string;
}

/** Body of POST /orders ("Sipariş ekle"); only the fields this site sends. */
export interface SentosOrderPost {
  order_id: string;
  order_code: string;
  /** 1 = Onay bekliyor (the owner approves it in Sentos). */
  status: 1;
  channel_id: number;
  order_date: string;
  currency: "TL";
  payment_method: string;
  shipping_total: number;
  service_fee: number;
  note?: string;
  customer: { name: string; mail_address: string; phone?: string };
  invoice_address: SentosAddress;
  shipment_address: SentosAddress;
  lines: SentosOrderLine[];
}

export interface SentosCreatedOrder {
  id: number;
  order_id?: string;
  order_code?: string;
}

export interface SentosConfig {
  url: string;
  key: string;
  secret: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /** A local test server (http://127.0.0.1:…). Never on the live site. */
  allowLocal?: boolean;
}

export function assertSafeSentosUrl(url: string, allowLocal = false) {
  const u = new URL(url);
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname);
  if (allowLocal && local && (u.protocol === "http:" || u.protocol === "https:")) return u.origin;
  if (u.protocol !== "https:" || !/^[a-z0-9-]+\.sentos\.com\.tr$/i.test(u.hostname)) {
    throw new Error("SENTOS_URL must be https://<firma>.sentos.com.tr (the address used to log into the Sentos panel)");
  }
  return u.origin;
}

const asList = <T,>(body: unknown): T[] => {
  if (Array.isArray(body)) return body as T[];
  const data = (body as { data?: unknown } | null)?.data;
  return Array.isArray(data) ? (data as T[]) : [];
};

export function createSentosClient(cfg: SentosConfig) {
  const origin = assertSafeSentosUrl(cfg.url, cfg.allowLocal);
  const doFetch = cfg.fetchImpl ?? fetch;
  const auth = "Basic " + Buffer.from(`${cfg.key}:${cfg.secret}`).toString("base64");

  async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
    const res = await doFetch(`${origin}/api${path}`, {
      method: init.method ?? "GET",
      headers: { Authorization: auth, "Content-Type": "application/json", Accept: "application/json", "User-Agent": "maxycell-site/1.0" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(cfg.timeoutMs ?? 15_000),
    });
    const text = await res.text().catch(() => "");
    if (!res.ok) {
      let detail = text.slice(0, 600);
      try {
        const j = JSON.parse(text) as { message?: unknown; errors?: unknown; error?: unknown };
        detail = JSON.stringify(j.errors ?? j.message ?? j.error ?? j);
      } catch {
        /* not JSON */
      }
      throw new SentosError(res.status, path.split("?")[0], detail);
    }
    try {
      return (text ? JSON.parse(text) : {}) as T;
    } catch {
      throw new SentosError(502, path.split("?")[0], "answer is not JSON");
    }
  }

  return {
    listChannels: async () => asList<SentosChannel>(await call<unknown>("/sales-channels")),
    createChannel: async (body: Omit<SentosChannel, "id">) => {
      const out = await call<{ id?: number; data?: SentosChannel } & Partial<SentosChannel>>("/sales-channels", { method: "POST", body });
      const id = out.id ?? out.data?.id;
      if (!id) throw new SentosError(200, "/sales-channels", "no id in the answer");
      return { ...body, id } as SentosChannel;
    },
    listWarehouses: async () => asList<SentosWarehouse>(await call<unknown>("/warehouses")),
    /**
     * Files one order. An answer that is JSON, successful and error-free means Sentos has it, even when no id can be
     * read from it (then `id` is undefined and a later cancellation is left to the owner). A 2xx that is not JSON
     * (a maintenance page) throws like an outage: the order is sent again later and Sentos refuses a duplicate.
     */
    createOrder: async (body: SentosOrderPost): Promise<{ id?: number }> => {
      const out = await call<{ errors?: unknown; order?: SentosCreatedOrder; id?: number; data?: { id?: number } }>("/orders", { method: "POST", body });
      const errors = Array.isArray(out.errors) ? out.errors : out.errors && typeof out.errors === "object" ? Object.values(out.errors) : [];
      if (errors.length) throw new SentosError(422, "/orders", JSON.stringify(out.errors));
      const id = [out.order?.id, out.id, out.data?.id].find((x) => Number.isInteger(x) && (x as number) > 0);
      return { id };
    },
    /** Cancels an order this site created; add_stock puts the pieces back into the warehouse. */
    cancelOrder: async (sentosId: number, reason: string, date: string) => {
      if (!Number.isInteger(sentosId) || sentosId <= 0) throw new Error("invalid Sentos order id");
      return call<unknown>(`/orders/${sentosId}`, { method: "PUT", body: { status: 6, add_stock: true, cancel_reason: reason.slice(0, 200), cancel_date: date } });
    },
  };
}

export type SentosClient = ReturnType<typeof createSentosClient>;

/**
 * Sentos refused an order because one with the same order_id / order_code already exists (an earlier try reached it).
 * Only a refusal that names the order id or code AND says "already / taken / unique" counts; anything else stays a refusal.
 */
export const isDuplicateOrder = (err: unknown) =>
  err instanceof SentosError &&
  [400, 409, 422].includes(err.status) &&
  /order[_ ]?(id|code)|sipariş (no|numara|kodu)/i.test(err.detail) &&
  /already|taken|unique|duplicate|zaten|mevcut|daha önce/i.test(err.detail);
