/**
 * What the owner may do to an order from /yonetim, as a pure state machine (no I/O): which buttons an order gets,
 * input validation, and the exact store change + notes an action makes. The route (src/app/yonetim/api/islem) adds
 * the session, the store calls and the audit log.
 *
 * Money is never moved here: "İptal et" only changes the status; card refunds are made in the iyzico panel.
 */
import type { PaymentMethod } from "./types";

export type AdminAction = "prepare" | "bacs_paid" | "shipped" | "cancel";

export const ACTION_LABEL: Record<AdminAction, string> = {
  prepare: "Hazırlanıyor",
  bacs_paid: "Havale ödemesi alındı",
  shipped: "Kargoya verildi",
  cancel: "İptal et",
};

/**
 * Carriers in the select. Tracking links only where the address is a stable public lookup; the others get the number only.
 * Check a link once with a real shipment before relying on it: carriers change these pages.
 */
export const CARRIERS: { id: string; label: string; track?: (no: string) => string }[] = [
  { id: "yurtici", label: "Yurtiçi Kargo", track: (n) => `https://www.yurticikargo.com/tr/online-servisler/gonderi-sorgula?code=${encodeURIComponent(n)}` },
  { id: "aras", label: "Aras Kargo", track: (n) => `https://kargotakip.araskargo.com.tr/mainpage.aspx?code=${encodeURIComponent(n)}` },
  { id: "mng", label: "MNG Kargo" },
  { id: "ptt", label: "PTT Kargo", track: (n) => `https://gonderitakip.ptt.gov.tr/Track/Verify?q=${encodeURIComponent(n)}` },
  { id: "surat", label: "Sürat Kargo" },
  { id: "dhl", label: "DHL", track: (n) => `https://www.dhl.com/tr-tr/home/tracking.html?tracking-id=${encodeURIComponent(n)}` },
  { id: "ups", label: "UPS", track: (n) => `https://www.ups.com/track?loc=tr_TR&tracknum=${encodeURIComponent(n)}` },
  { id: "diger", label: "Diğer" },
];

/** Statuses an action may start from. Anything else (completed, refunded, a custom status…) gets no buttons. */
const FROM: Record<AdminAction, (status: string, payment: PaymentMethod) => boolean> = {
  // Cash/card on delivery waiting for the shop. A card order must never be released this way (it may be unpaid), and a
  // bank transfer has its own button.
  prepare: (s, p) => (p === "cod" || p === "cod_card") && (s === "pending" || s === "on-hold"),
  bacs_paid: (s, p) => p === "bacs" && s === "on-hold",
  shipped: (s) => s === "processing",
  cancel: (s) => ["pending", "on-hold", "processing", "failed"].includes(s),
};

const TARGET: Record<AdminAction, string> = { prepare: "processing", bacs_paid: "processing", shipped: "completed", cancel: "cancelled" };

export const allowedActions = (status: string, payment: PaymentMethod): AdminAction[] =>
  (Object.keys(FROM) as AdminAction[]).filter((a) => FROM[a](status, payment));

/** The store's gateway id → the storefront's payment method (cod_card is only known from the order log). */
export const paymentFromGateway = (gateway: string | undefined, logged?: PaymentMethod): PaymentMethod => {
  if (gateway === "bacs") return "bacs";
  if (gateway === "cod") return logged === "cod_card" ? "cod_card" : "cod";
  if (gateway) return "card";
  return logged ?? "card";
};

/**
 * The request id the confirm button sends next (see executeAction: a success is replayed for the same id). After a
 * refusal or error answer a fresh id makes "Evet" a real new attempt; after no answer at all (network) the same id is
 * kept, since the request may have gone through and must not run twice.
 */
export const nextRequestId = (current: string, answer: "ok" | "refused" | "none", make: () => string) => (answer === "refused" ? make() : current);

export interface ActionInput {
  action: AdminAction;
  orderId: string;
  /** The status the owner saw when the page was loaded (optimistic check). */
  expectedStatus: string;
  /** One per click: a repeated request with the same id returns the first answer instead of acting twice. */
  requestId: string;
  carrier?: string;
  carrierOther?: string;
  tracking?: string;
  reason?: string;
}

const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";

export function validateActionInput(body: unknown): { ok: true; input: ActionInput } | { ok: false; error: string } {
  if (typeof body !== "object" || body === null) return { ok: false, error: "Geçersiz istek." };
  const b = body as Record<string, unknown>;
  const action = b.action as AdminAction;
  if (!(action in ACTION_LABEL)) return { ok: false, error: "Bilinmeyen işlem." };
  const orderId = clean(b.orderId, 20);
  if (!/^\d{1,12}$/.test(orderId)) return { ok: false, error: "Sipariş numarası geçersiz." };
  const expectedStatus = clean(b.expectedStatus, 40);
  if (!/^[a-z0-9_-]{2,40}$/.test(expectedStatus)) return { ok: false, error: "Sayfayı yenileyip tekrar deneyin." };
  const requestId = clean(b.requestId, 64);
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(requestId)) return { ok: false, error: "Sayfayı yenileyip tekrar deneyin." };
  const input: ActionInput = { action, orderId, expectedStatus, requestId };
  if (action === "shipped") {
    const carrier = clean(b.carrier, 20);
    if (!CARRIERS.some((c) => c.id === carrier)) return { ok: false, error: "Kargo firmasını seçin." };
    const tracking = clean(b.tracking, 40).replace(/\s/g, "");
    if (!/^[A-Za-z0-9-]{5,40}$/.test(tracking)) return { ok: false, error: "Takip numarası 5–40 harf/rakam olmalı." };
    input.carrier = carrier;
    input.tracking = tracking;
    if (carrier === "diger") {
      const other = clean(b.carrierOther, 40);
      if (other.length < 2) return { ok: false, error: "Kargo firmasının adını yazın." };
      input.carrierOther = other;
    }
  }
  if (action === "cancel") {
    const reason = clean(b.reason, 300);
    if (reason.length < 3) return { ok: false, error: "İptal nedenini yazın." };
    input.reason = reason;
  }
  return { ok: true, input };
}

export const carrierName = (input: Pick<ActionInput, "carrier" | "carrierOther">) =>
  input.carrier === "diger" ? input.carrierOther ?? "Diğer" : CARRIERS.find((c) => c.id === input.carrier)?.label ?? "";

export const trackingUrl = (input: Pick<ActionInput, "carrier" | "tracking">) =>
  input.tracking ? CARRIERS.find((c) => c.id === input.carrier)?.track?.(input.tracking) : undefined;

export interface ActionPlan {
  targetStatus: string;
  /** Note WooCommerce e-mails to the customer (shipping details). */
  customerNote?: string;
  /** Private note for the shop's own history: "[Maxycell yönetim] <email>: <action>". */
  privateNote: string;
  /** Short text for the audit log. */
  summary: string;
}

export type PlanResult = { ok: true; plan: ActionPlan } | { ok: false; code: "stale" | "not_allowed"; message: string };

export function planAction(input: ActionInput, current: { status: string; payment: PaymentMethod }, who: string): PlanResult {
  // Optimistic check: someone (the store, Sentos, another tab) changed the order since the page was loaded.
  if (current.status !== input.expectedStatus) {
    return { ok: false, code: "stale", message: `Sipariş durumu bu sayfa açıldıktan sonra değişmiş (şu an: ${current.status}). Sayfayı yenileyip tekrar bakın.` };
  }
  if (!FROM[input.action](current.status, current.payment)) {
    return { ok: false, code: "not_allowed", message: `"${ACTION_LABEL[input.action]}" bu siparişte yapılamaz (durum: ${current.status}).` };
  }
  const target = TARGET[input.action];
  let summary: string = ACTION_LABEL[input.action];
  let customerNote: string | undefined;
  if (input.action === "shipped") {
    const name = carrierName(input);
    const url = trackingUrl(input);
    summary = `Kargoya verildi (${name}, takip ${input.tracking})`;
    customerNote = [`Siparişiniz kargoya verildi.`, `Kargo firması: ${name}.`, `Takip numarası: ${input.tracking}.`, url ? `Kargonuzu buradan takip edebilirsiniz: ${url}` : ""].filter(Boolean).join(" ");
  }
  if (input.action === "cancel") summary = `İptal edildi: ${input.reason}`;
  return { ok: true, plan: { targetStatus: target, customerNote, privateNote: `[Maxycell yönetim] ${who}: ${summary}`, summary } };
}
