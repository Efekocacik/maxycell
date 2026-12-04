/**
 * Minimal WooCommerce REST (wc/v3) client for the owner screen: read orders and notes, change a status, add a note.
 * Pure (no environment access) so it can be tested against a fake REST server; src/lib/wooAdmin.ts wires it to the
 * WOO_ADMIN_* settings. Basic auth, only ever over HTTPS (plain http only for a local test store).
 */

export interface WooAdminOrder {
  id: number;
  number: string;
  status: string;
  date_created?: string;
  date_paid?: string | null;
  /** The *_gmt twins are UTC without a zone suffix; the plain ones are in the store's own time zone. */
  date_paid_gmt?: string | null;
  date_completed?: string | null;
  payment_method?: string;
  payment_method_title?: string;
  transaction_id?: string;
  total?: string;
  shipping_total?: string;
  shipping_lines?: { method_title?: string; total?: string }[];
}

export interface WooAdminNote {
  id: number;
  date_created: string;
  date_created_gmt?: string;
  note: string;
  customer_note: boolean;
  author?: string;
}

export class WooAdminError extends Error {
  /** The REST error code when the store sent one (e.g. woocommerce_rest_shop_order_invalid_id), else a short text. */
  readonly detail: string;
  constructor(readonly status: number, readonly path: string, detail: string) {
    super(`WooCommerce ${status} ${path}: ${detail}`);
    this.detail = detail;
  }
  /** The key exists but may not do this (read-only key, revoked key, wrong user permissions). */
  get denied() {
    return this.status === 401 || this.status === 403;
  }
}

/**
 * The store's own answer that an order id does not exist (deleted for good). A bare 404 is not enough: with the
 * WooCommerce plugin switched off, a wrong address or a proxy page every route answers 404 (rest_no_route, HTML), and
 * reading that as "deleted" would cancel real orders.
 */
export const isMissingOrder = (err: unknown) => err instanceof WooAdminError && err.status === 404 && err.detail === "woocommerce_rest_shop_order_invalid_id";

/** Only the fields the screen shows: the customer's personal data already lives in the order log. */
const ORDER_FIELDS = "id,number,status,date_created,date_paid,date_paid_gmt,date_completed,payment_method,payment_method_title,transaction_id,total,shipping_total,shipping_lines";

/** The backfill (orderImport.ts) also needs the buyer and the lines: the order log keeps them for every site order. */
const IMPORT_FIELDS = "id,number,status,date_created,date_created_gmt,payment_method,customer_note,total,shipping_total,shipping_tax,fee_lines,line_items,billing,shipping,meta_data";

export interface WooAdminConfig {
  url: string;
  key: string;
  secret: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export function assertSafeStoreUrl(url: string) {
  const u = new URL(url);
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname);
  if (u.protocol !== "https:" && !(local && u.protocol === "http:")) throw new Error("WOO_URL must be https:// (store keys are never sent over plain http)");
  return u.origin;
}

export const validOrderId = (id: string) => /^\d{1,12}$/.test(id);

export function createWooAdminClient(cfg: WooAdminConfig) {
  const origin = assertSafeStoreUrl(cfg.url);
  const doFetch = cfg.fetchImpl ?? fetch;
  const auth = "Basic " + Buffer.from(`${cfg.key}:${cfg.secret}`).toString("base64");

  async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
    const res = await doFetch(`${origin}/wp-json/wc/v3${path}`, {
      method: init.method ?? "GET",
      headers: { Authorization: auth, "Content-Type": "application/json", Accept: "application/json", "User-Agent": "maxycell-yonetim/1.0" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(cfg.timeoutMs ?? 10_000),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      let detail = text.slice(0, 200);
      try {
        const j = JSON.parse(text) as { code?: string; message?: string };
        detail = j.code ?? j.message ?? detail;
      } catch {
        /* not JSON */
      }
      throw new WooAdminError(res.status, path.split("?")[0], detail);
    }
    return (await res.json()) as T;
  }

  const idOrThrow = (id: string) => {
    if (!validOrderId(id)) throw new Error("invalid order id");
    return id;
  };

  return {
    getOrder: async (id: string) => call<WooAdminOrder>(`/orders/${idOrThrow(id)}?_fields=${ORDER_FIELDS}`),
    /**
     * Just one order's status, by id. The list (status=any) leaves out statuses registered with exclude_from_search
     * (trash, and some plugins' own, e.g. a cargo plugin's "shipped"); this read sees them. An id the store does not
     * know throws a WooAdminError that isMissingOrder() recognises.
     */
    async getOrderStatus(id: string): Promise<{ id: number; status: string }> {
      const o = await call<{ id?: unknown; status?: unknown }>(`/orders/${idOrThrow(id)}?_fields=id,status`);
      // An answer without a status, or about another order (a cache or plugin page with a 200), proves nothing.
      if (typeof o?.status !== "string" || !o.status || Number(o.id) !== Number(id)) throw new WooAdminError(200, `/orders/${id}`, "not an answer about this order");
      return { id: Number(o.id), status: o.status };
    },
    /** Orders by id, in chunks of 100 (the REST maximum). Ids the store does not know are simply missing. */
    async listOrders(ids: string[]): Promise<WooAdminOrder[]> {
      const valid = [...new Set(ids.filter(validOrderId))];
      const out: WooAdminOrder[] = [];
      for (let i = 0; i < valid.length; i += 100) {
        const chunk = valid.slice(i, i + 100);
        out.push(...(await call<WooAdminOrder[]>(`/orders?include=${chunk.join(",")}&per_page=100&status=any&_fields=${ORDER_FIELDS}`)));
      }
      return out;
    },
    /**
     * One page (100, oldest first) of every order created after `afterIso`, for the backfill; the caller keeps only the
     * site's own (orderImport.isSiteOrder). No server-side source filter: one that guessed wrong would skip orders silently.
     */
    listOrdersSince: async (afterIso: string, page: number) =>
      call<import("./orderImport").WooImportOrder[]>(
        `/orders?after=${encodeURIComponent(afterIso)}&status=any&orderby=date&order=asc&per_page=100&page=${Math.max(1, Math.floor(page))}&_fields=${IMPORT_FIELDS}`,
      ),
    /** Full orders (buyer, lines with the store SKUs, status) by id, for sending them on to Sentos. Chunks of 100. */
    async listOrdersFull(ids: string[]): Promise<import("./orderImport").WooImportOrder[]> {
      const valid = [...new Set(ids.filter(validOrderId))];
      const out: import("./orderImport").WooImportOrder[] = [];
      for (let i = 0; i < valid.length; i += 100) {
        const chunk = valid.slice(i, i + 100);
        out.push(...(await call<import("./orderImport").WooImportOrder[]>(`/orders?include=${chunk.join(",")}&per_page=100&status=any&_fields=${IMPORT_FIELDS}`)));
      }
      return out;
    },
    listNotes: async (id: string) => call<WooAdminNote[]>(`/orders/${idOrThrow(id)}/notes?type=any`),
    setStatus: async (id: string, status: string) => call<WooAdminOrder>(`/orders/${idOrThrow(id)}?_fields=${ORDER_FIELDS}`, { method: "PUT", body: { status } }),
    /** customer=true: WooCommerce e-mails the note to the customer. */
    addNote: async (id: string, note: string, customer: boolean) => call<WooAdminNote>(`/orders/${idOrThrow(id)}/notes`, { method: "POST", body: { note: note.slice(0, 1000), customer_note: customer } }),
    /** Cheapest call that proves the key may read orders. */
    probe: () => call<unknown[]>(`/orders?per_page=1&_fields=id`),
  };
}

export type WooAdminClient = ReturnType<typeof createWooAdminClient>;
