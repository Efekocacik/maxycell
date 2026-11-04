import "server-only";
import { NextResponse } from "next/server";
import { retrieveCheckoutForm, type IyzicoRetrieveResult, type ThreeDSPaymentResult } from "./iyzico";
import { assessPayment, flagPaymentReceived, getOrder, listReconcilable, loadOrderStrict, markOrderCancelled, markOrderFailed, markOrderOnHold, markOrderPaid, type OrderView, type PaymentRecord } from "./orders";
import { attachOrderCookie } from "./orderCookie";
import { safeOrderId } from "./validate";

/**
 * Turns "iyzico says this payment happened" into the right state of the store order. One place for every entry point
 * (the customer's return, the 3D Secure return, the reconciliation cron), so they cannot disagree.
 *
 * The rule that shapes everything: once iyzico said SUCCESS the customer has been charged. From then on the only
 * outcomes are "paid", "held for review" and "paid but our store could not be updated yet"; never "try another card".
 */
export type Settlement =
  | { kind: "paid"; order: OrderView }
  /** Money received, goods not released: iyzico fraud review, an amount/currency mismatch, or a test payment on the live site. */
  | { kind: "held"; why: "fraud" | "mismatch" | "sandbox"; order: OrderView }
  /** Charged at iyzico, but the store could not be updated (even after retries). The reconcile cron finishes it. */
  | { kind: "waiting"; orderId: string }
  /** A genuine failure: nothing was charged, another card may be tried. */
  | { kind: "failed"; orderId?: string; reason: string }
  /** Not final yet (the customer left iyzico's page, or 3D Secure is still open). Nothing is changed. */
  | { kind: "open"; orderId?: string; /** iyzico answered with an error (not a clean "not paid"): charged-or-not is unknown. */ error?: string }
  /** The payment does not belong to the order it was presented for. Nothing is changed. */
  | { kind: "rejected" }
  /** iyzico could not be asked, or the answer names no order. Charged-or-not is unknown. */
  | { kind: "unverified" };

export interface PaymentFacts {
  success: boolean;
  basketId?: string;
  paymentId?: string;
  paidPrice?: string;
  currency?: string;
  fraudStatus?: number | string;
  installment?: number;
  errorMessage?: string;
}

/** Retry schedule for store writes after a successful payment (ms before attempts 2 and 3). Tests shorten it. */
export const settleTuning = { retryDelaysMs: [300, 1200] as number[] };

const sleep = (ms: number) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());
const inflight = new Map<string, Promise<Settlement>>();

function factsOf(r: IyzicoRetrieveResult | ThreeDSPaymentResult, success: boolean): PaymentFacts {
  return { success, basketId: r.basketId, paymentId: r.paymentId, paidPrice: r.paidPrice, currency: r.currency, fraudStatus: r.fraudStatus, installment: r.installment, errorMessage: r.errorMessage };
}

async function settleOnce(orderId: string, ref: string, rec: PaymentRecord, f: PaymentFacts): Promise<Settlement> {
  const order = await loadOrderStrict(orderId); // throws when the store can't be asked: the caller retries
  if (!order) {
    console.error("[iyzico] payment for an order the store does not know", orderId, rec.paymentId);
    return { kind: "waiting", orderId };
  }
  if (order.payment !== "card") return { kind: "rejected" };
  if (!["pending", "failed", "on-hold", "cancelled"].includes(order.status)) {
    // Already settled (double callback, cron racing the customer's return): nothing to write.
    return order.sandbox ? { kind: "held", why: "sandbox", order } : { kind: "paid", order };
  }
  // A replayed callback (anyone holding the token can post it again) must not revive an order that was paid earlier and
  // since cancelled, refunded or failed by staff: a payment is already on record, only a pending review may be released.
  if (order.iyzicoPaymentId && ["cancelled", "failed"].includes(order.status)) {
    console.error("[iyzico] replay on a closed order ignored", orderId);
    return { kind: "rejected" };
  }
  if (order.iyzicoPaymentId && order.status === "on-hold" && !order.review) {
    console.error("[iyzico] replay on an order held by staff ignored", orderId);
    return { kind: "rejected" };
  }
  const verdict = assessPayment(order, f);
  if (verdict === "basket") return { kind: "rejected" };
  if (verdict !== "ok") {
    console.error("[iyzico] payment does not cover order", orderId, verdict);
    if (!(order.status === "on-hold" && order.review === "mismatch")) {
      const held = await markOrderOnHold(orderId, "mismatch", `Ödeme alındı ama ${verdict === "currency" ? "para birimi TRY değil" : "tutar siparişi karşılamıyor"} (sipariş ${order.total} TRY, iyzico ${f.paidPrice ?? "?"} ${f.currency ?? "?"}). İyzico panelinden kontrol edin; sipariş serbest bırakılmadı.`, rec);
      return { kind: "held", why: "mismatch", order: (held as OrderView | undefined) ?? { ...order, status: "on-hold" } };
    }
    return { kind: "held", why: "mismatch", order };
  }
  // fraudStatus: 1 approved, 0 under review, -1 refused. Absent (older accounts) counts as approved.
  const fraud = f.fraudStatus === undefined || f.fraudStatus === "" ? 1 : Number(f.fraudStatus);
  if (fraud === -1) {
    await markOrderFailed(orderId, "iyzico risk kontrolü ödemeyi reddetti", { fromOnHold: true });
    return { kind: "failed", orderId, reason: "fraud" };
  }
  if (fraud !== 1) {
    if (!(order.status === "on-hold" && order.review === "fraud")) {
      const held = await markOrderOnHold(orderId, "fraud", "Ödeme alındı, iyzico risk incelemesi sürüyor; onaylanana kadar göndermeyin.", rec);
      return { kind: "held", why: "fraud", order: (held as OrderView | undefined) ?? { ...order, status: "on-hold" } };
    }
    return { kind: "held", why: "fraud", order };
  }
  const updated = (await markOrderPaid(orderId, ref, rec)) as OrderView | undefined;
  const result = updated ?? { ...order, status: "processing" };
  return result.sandbox || result.status === "on-hold" ? { kind: "held", why: "sandbox", order: result } : { kind: "paid", order: result };
}

/**
 * Settle a payment iyzico reported. `expectOrderId` is what the caller claims (3D Secure return: a form field anyone
 * can post); it must agree with the basket id iyzico itself reports, otherwise nothing is touched.
 */
export async function settlePayment(f: PaymentFacts, ctx: { fallbackRef: string; expectOrderId?: string }): Promise<Settlement> {
  const orderId = safeOrderId(f.basketId);
  if (ctx.expectOrderId !== undefined && orderId && ctx.expectOrderId !== orderId) {
    console.error("[iyzico] payment presented for another order", ctx.expectOrderId, orderId);
    return { kind: "rejected" };
  }
  if (!f.success) {
    const reason = f.errorMessage ?? "payment failed";
    if (orderId) {
      try {
        await markOrderFailed(orderId, reason);
      } catch (err) {
        console.error("[iyzico] could not mark order failed", orderId, (err as Error).message);
      }
    }
    return { kind: "failed", orderId: orderId || undefined, reason };
  }
  if (!orderId) {
    console.error("[iyzico] payment succeeded but names no order", f.paymentId);
    return { kind: "unverified" };
  }
  const running = inflight.get(orderId);
  if (running) return running;
  const rec: PaymentRecord = { paymentId: f.paymentId, paidPrice: f.paidPrice, installment: f.installment };
  const job = (async (): Promise<Settlement> => {
    let last: unknown;
    for (let attempt = 0; attempt <= settleTuning.retryDelaysMs.length; attempt++) {
      try {
        return await settleOnce(orderId, f.paymentId ?? ctx.fallbackRef, rec, f);
      } catch (err) {
        last = err;
        console.error(`[iyzico] settling order ${orderId} failed (attempt ${attempt + 1})`, (err as Error).message);
        await sleep(settleTuning.retryDelaysMs[attempt] ?? 0);
      }
    }
    // Loud on purpose: a customer has been charged and the order is still unpaid in the store.
    console.error(`[iyzico] PAID AT IYZICO BUT ORDER NOT UPDATED order=${orderId} paymentId=${rec.paymentId} paid=${rec.paidPrice}`, (last as Error)?.message);
    await flagPaymentReceived(orderId, "Ödeme iyzico'da alındı ama mağaza siparişi güncellenemedi; otomatik uzlaştırma yeniden deneyecek. Müşteriden tekrar ödeme istemeyin.", rec);
    return { kind: "waiting", orderId } as Settlement;
  })().finally(() => inflight.delete(orderId));
  inflight.set(orderId, job);
  return job;
}

/** The customer returned from iyzico's payment page (or the cron asks about a stored token). */
export async function settleFromToken(token: string): Promise<Settlement> {
  let result: IyzicoRetrieveResult;
  try {
    result = await retrieveCheckoutForm(token);
  } catch (err) {
    console.error("[iyzico] retrieve failed", (err as Error).message);
    return { kind: "unverified" };
  }
  // Not an answer iyzico gave (gateway error page, garbled body): the customer may or may not have been charged.
  if (!result || (result.status !== "success" && result.status !== "failure")) {
    console.error("[iyzico] retrieve returned no usable answer");
    return { kind: "unverified" };
  }
  if (result.status === "success" && result.paymentStatus === "SUCCESS") return settlePayment(factsOf(result, true), { fallbackRef: token });
  if (result.status === "success" && result.paymentStatus === "FAILURE") return settlePayment(factsOf(result, false), { fallbackRef: token });
  // Anything else (INIT/CALLBACK 3D Secure, an unknown or expired token) is not a final answer.
  // status "failure" is iyzico reporting an error (system error, auth, rate limit, unknown token): never read it as "not charged".
  return { kind: "open", orderId: safeOrderId(result.basketId) || undefined, ...(result.status === "failure" ? { error: String(result.errorCode ?? result.errorMessage ?? "failure").slice(0, 60) } : {}) };
}

/** Result of the on-site 3D Secure completion; `expectOrderId` is the (untrusted) id from the posted form. */
export function settleThreeDS(result: ThreeDSPaymentResult, expectOrderId: string, paymentId: string) {
  return settlePayment(factsOf(result, result.status === "success"), { fallbackRef: paymentId, expectOrderId });
}

/** Where to send the customer, and the receipt cookie for the confirmation page when we know the order. */
export async function settlementRedirect(origin: string, s: Settlement): Promise<NextResponse> {
  const to = (path: string) => NextResponse.redirect(`${origin}${path}`, 303);
  const odeme = (orderId?: string) => to(`/odeme?hata=odeme${orderId ? `&siparis=${encodeURIComponent(orderId)}` : ""}`);
  const siparis = (order: OrderView, state: string) => {
    const res = to(`/siparis/${encodeURIComponent(order.id)}?odeme=${state}`);
    attachOrderCookie(res, order);
    return res;
  };
  switch (s.kind) {
    case "paid":
      return siparis(s.order, "basarili");
    case "held":
      return siparis(s.order, s.why === "sandbox" ? "test" : "inceleniyor");
    case "waiting": {
      const order = await getOrder(s.orderId);
      if (order) return siparis(order, "beklemede");
      return to(`/siparis/${encodeURIComponent(s.orderId)}?odeme=beklemede`);
    }
    case "open":
      // An error answer says nothing about the charge: do not tell the customer "nothing was charged".
      return s.error ? to("/odeme?hata=dogrulanamadi") : odeme(s.orderId);
    case "failed":
      return odeme(s.orderId);
    case "rejected":
      return odeme();
    case "unverified":
      return to("/odeme?hata=dogrulanamadi");
  }
}

export interface ReconcileReport {
  checked: number;
  paid: number;
  held: number;
  failed: number;
  cancelled: number;
  waiting: number;
  skipped: number;
  errors: number;
}

/** Orders older than this whose payment page never produced a payment are given up on (iyzico's page expires well before). */
const ABANDON_AFTER_MS = 90 * 60 * 1000;
const MAX_PER_RUN = 40;

/**
 * Cron entry point: finds card orders that are still unsettled 5 minutes to 48 hours after their payment page was
 * requested and asks iyzico about each. Paid ones are released (the customer closed the tab on iyzico's page), refused
 * ones are failed, abandoned ones are cancelled so the stock is not held forever.
 */
export async function reconcilePayments(now = Date.now()): Promise<ReconcileReport> {
  const report: ReconcileReport = { checked: 0, paid: 0, held: 0, failed: 0, cancelled: 0, waiting: 0, skipped: 0, errors: 0 };
  const candidates = (await listReconcilable({ minAgeMs: 5 * 60_000, maxAgeMs: 48 * 3_600_000, now })).slice(0, MAX_PER_RUN);
  for (const o of candidates) {
    report.checked++;
    try {
      const s = await settleFromToken(o.iyzicoToken!);
      if (s.kind === "paid") report.paid++;
      else if (s.kind === "held") report.held++;
      else if (s.kind === "failed") report.failed++;
      else if (s.kind === "waiting") report.waiting++;
      else if (s.kind === "open") {
        if (now - (o.initAt ?? now) > ABANDON_AFTER_MS && o.status === "pending") {
          await markOrderCancelled(o.id, `Ödeme sayfası tamamlanmadan terk edildi (otomatik uzlaştırma${s.error ? `, iyzico yanıtı: ${s.error}` : ""}).`);
          report.cancelled++;
        } else report.skipped++;
      } else report.errors++;
    } catch (err) {
      report.errors++;
      console.error("[reconcile] order failed", o.id, (err as Error).message);
    }
  }
  return report;
}
