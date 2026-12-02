import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { allProducts } from "@/data/products";
import { liveOrders, orderRecords } from "./adminOrders";
import { addDays, istanbulDay, paymentUnconfirmed, toRows, type Row } from "./adminView";
import { buildNotices, isCurrent, isOpenStatus, statusMix, type PanelNotice } from "./adminDashboard";
import { parseUi, UI_COOKIE } from "./adminUi";
import { catalogFreshness, getCatalogReport, getSellableCatalog } from "./catalog";
import { env } from "./env";
import { orderLogWritable, RETENTION_DAYS } from "./orderLog";
import { orderMode } from "./orders";
import { storeCapability, type StoreCapability } from "./wooAdmin";
import { STORE_REVALIDATE_SECONDS } from "./woocommerce";

/** Live store data for at most this many of the newest orders (older ones show the logged status), as on the list. */
const LIVE_LIMIT = 500;

/**
 * Every page of the panel reads the same rows (the order log, newest first, with the store's live status when a key can
 * read). `cache` keeps it to one read per request even though the layout and the page both ask.
 */
export const panelRows = cache(async (): Promise<{ rows: Row[]; live: boolean }> => {
  const records = await orderRecords();
  const live = storeCapability().configured ? await liveOrders(records.slice(0, LIVE_LIMIT).map((r) => r.id)) : undefined;
  return { rows: toRows(records, live), live: Boolean(live) };
});

/**
 * `live`: the store's latest answer is in use. While the store fails the catalog keeps its last good answer (source
 * still "store"), so the panel must not call that live. `datedAt`: the store's clock on the answer in use.
 */
export const panelCatalog = cache(async () => {
  const [all, report] = await Promise.all([getSellableCatalog(), getCatalogReport()]);
  const fresh = catalogFreshness();
  const fromStore = report.source === "store";
  return { all, report, fromStore, live: fromStore && !fresh.failingSince, datedAt: fromStore ? fresh.datedAt : undefined };
});

/** Theme and accent chosen on this browser (Ayarlar), read on the server so the first paint has the right colours. */
export async function panelUi() {
  return parseUi((await cookies()).get(UI_COOKIE)?.value);
}

export interface ShellData {
  /** Statuses read from the store (a key is set and it answered); false: the order log only. */
  live: boolean;
  /** Current rows only (see isCurrent): 0 without a store key. */
  openCount: number;
  shipCount: number;
  /** Undefined without current statuses: a logged status is never "completed". */
  completionPct?: number;
  notices: PanelNotice[];
}

export async function loadShell(now = new Date()): Promise<ShellData> {
  const [{ rows, live }, { report, live: storeLive }] = await Promise.all([panelRows(), panelCatalog()]);
  const today = istanbulDay(now.toISOString());
  const from = addDays(today, -29);
  const current = rows.filter(isCurrent);
  const mix = statusMix(current.filter((r) => istanbulDay(r.rec.createdAt) >= from));
  // rows are newest first, so each group's first row is its newest order
  const ship = current.filter((r) => r.status === "processing");
  const hold = current.filter((r) => r.status === "on-hold" && r.rec.payment === "bacs");
  const card = current.filter(paymentUnconfirmed);
  const toShip = ship.length;
  return {
    live,
    openCount: current.filter((r) => isOpenStatus(r.status)).length,
    shipCount: toShip,
    completionPct: live && mix.total ? Math.round((mix.completed / mix.total) * 100) : undefined,
    notices: buildNotices({
      toShip,
      onHold: hold.length,
      cardUnconfirmed: card.length,
      storeLive,
      unmatchedStore: report.unmatchedStoreProducts.length,
      skuIssues: report.storeSkuIssues.length,
      newest: { ship: ship[0]?.rec.id, hold: hold[0]?.rec.id, card: card[0]?.rec.id },
    }),
  };
}

export interface FlowPrice {
  sku: string;
  model: string;
  cards: number;
  price: number;
  inStock: boolean;
  bound: boolean;
  comingSoon: boolean;
  wooId?: number;
}

/** Everything the Veri akışı page shows: where the prices come from, where orders go, and how fresh each is. */
export interface FlowData {
  checkedAt: string;
  store: {
    host?: string;
    /** How orders are created: "store-api" (public Store API, the live setup), "woocommerce" (REST keys) or "local". */
    mode: "woocommerce" | "store-api" | "local";
    source: "store" | "bundled";
    /** When the store produced the prices on show (Date header of its answer). */
    datedAt?: string;
    lastGoodAt?: string;
    failingSince?: string;
    refreshSeconds: number;
    models: { total: number; bound: number; inStock: number };
    packs: { total: number; bound: number; inStock: number; byStoreSku: number };
    unmatched: { id: number; sku: string; name: string }[];
    skuIssues: number;
    comingSoon: number;
  };
  prices: FlowPrice[];
  orders: {
    logged: number;
    today: number;
    last?: { id: string; number: string; createdAt: string; total: number; payment: string; status: string };
    writable: boolean;
    retentionDays: number;
  };
  key: StoreCapability;
}

export async function loadFlow(now = new Date()): Promise<FlowData> {
  const [{ rows }, { all, report, datedAt }, writable] = await Promise.all([panelRows(), panelCatalog(), orderLogWritable()]);
  const fresh = catalogFreshness();
  const today = istanbulDay(now.toISOString());
  const host = env.wooUrl ? new URL(env.wooUrl).host : undefined;
  const last = rows[0];
  return {
    checkedAt: now.toISOString(),
    store: {
      host,
      mode: orderMode(),
      source: report.source,
      datedAt,
      lastGoodAt: fresh.lastGoodAt,
      failingSince: fresh.failingSince,
      refreshSeconds: STORE_REVALIDATE_SECONDS,
      models: { total: report.total, bound: report.bound, inStock: report.inStock },
      packs: { total: report.packs.total, bound: report.packs.bound, inStock: report.packs.inStock, byStoreSku: report.packs.boundByStoreSku },
      unmatched: report.unmatchedStoreProducts.map((u) => ({ id: u.id, sku: u.sku, name: u.name })),
      skuIssues: report.storeSkuIssues.length,
      comingSoon: all.filter((p) => p.comingSoon).length,
    },
    prices: allProducts.map((p) => {
      const l = all.find((x) => x.sku === p.sku);
      return {
        sku: p.sku,
        model: p.model,
        cards: p.cards ?? 1,
        price: l?.price ?? p.price,
        inStock: Boolean(l?.inStock),
        bound: Boolean(l?.wooId),
        comingSoon: Boolean(l?.comingSoon),
        wooId: l?.wooId,
      };
    }),
    orders: {
      logged: rows.length,
      today: rows.filter((r) => istanbulDay(r.rec.createdAt) === today).length,
      last: last ? { id: last.rec.id, number: last.rec.number, createdAt: last.rec.createdAt, total: last.rec.totals.total, payment: last.rec.payment, status: last.status } : undefined,
      writable,
      retentionDays: RETENTION_DAYS,
    },
    key: storeCapability(),
  };
}
