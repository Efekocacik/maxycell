/**
 * Store-wide commerce rules. Values can be overridden per deployment with public env vars so the
 * storefront estimate matches whichever WooCommerce store handles the orders:
 *   NEXT_PUBLIC_SHIPPING_FEE=120  NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD=0  NEXT_PUBLIC_COD_FEE=0
 * (threshold 0 disables free shipping). The checkout step always re-quotes server-side.
 */
import { formatPrice } from "./format";

const num = (v: string | undefined, fallback: number) => {
  const n = Number(v);
  return v !== undefined && v !== "" && Number.isFinite(n) ? n : fallback;
};

export const FREE_SHIPPING_THRESHOLD = num(process.env.NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD, 500);
export const SHIPPING_FEE = num(process.env.NEXT_PUBLIC_SHIPPING_FEE, 59.9);
/** Extra service fee charged by the courier for cash / card on delivery. */
export const COD_FEE = num(process.env.NEXT_PUBLIC_COD_FEE, 24.9);

export const shippingFor = (subtotal: number) => {
  if (subtotal === 0) return 0;
  if (FREE_SHIPPING_THRESHOLD > 0 && subtotal >= FREE_SHIPPING_THRESHOLD) return 0;
  return SHIPPING_FEE;
};

/**
 * Dispatch promise, one wording for every page (footer, hero, trust panel, contract, delivery page, FAQ).
 * It is conditional on purpose: out-of-stock models do not ship, and card / transfer orders wait for the payment.
 * The 3 working days are the legal outer limit the contract promises.
 */
export const DISPATCH_NOTE = "Stoktaki siparişler, hafta içi 15:00'e kadar onaylanınca aynı gün, sonrasında ertesi iş günü kargoya verilir.";
export const DISPATCH_LIMIT = "Kart ve havale ile ödemelerde sipariş, ödeme onayından sonra hazırlanır; her halde en geç 3 iş günü içinde kargoya verilir.";
/** Meta descriptions have no room for the full sentence. */
export const DISPATCH_SHORT = "Stoktaki ürünlerde aynı gün veya ertesi iş günü kargo";

/** Shipping fee and cash-on-delivery fee as sentences, derived from the numbers above so the pages can never disagree. */
export const SHIPPING_FEE_NOTE =
  FREE_SHIPPING_THRESHOLD > 0
    ? `${formatPrice(FREE_SHIPPING_THRESHOLD)} ve üzeri siparişlerde kargo ücretsizdir; altındaki siparişlerde ${formatPrice(SHIPPING_FEE)} kargo ücreti alınır.`
    : `Kargo ücreti ödeme adımında adresinize göre hesaplanıp gösterilir (${formatPrice(SHIPPING_FEE)}'den başlar).`;
export const COD_FEE_NOTE = COD_FEE > 0 ? `Kapıda ödemede ${formatPrice(COD_FEE)} kurye hizmet bedeli eklenir.` : "Kapıda ödemede ek hizmet bedeli alınmaz.";

export const codFeeFor = (payment: string) => (payment === "cod" || payment === "cod_card" ? COD_FEE : 0);

export const PAYMENT_METHODS = [
  {
    id: "cod" as const,
    title: "Kapıda Nakit Ödeme",
    description: "Siparişinizi teslim alırken kuryeye nakit ödeyin.",
    fee: COD_FEE,
    wooId: "cod",
  },
  {
    id: "cod_card" as const,
    title: "Kapıda Kredi Kartı",
    description: "Teslimatta kuryenin POS cihazıyla kartla ödeyin.",
    fee: COD_FEE,
    wooId: "cod",
  },
  {
    id: "card" as const,
    title: "Kredi / Banka Kartı",
    // No promise about installments: that depends on the payment account, not on this site.
    description: "Kredi veya banka kartınızla güvenli ödeme sayfasında, 3D Secure doğrulamasıyla ödeyin.",
    fee: 0,
    wooId: "iyzico",
  },
  {
    id: "bacs" as const,
    title: "Havale / EFT",
    description: "Sipariş sonrası banka bilgileri e-postanıza gönderilir.",
    fee: 0,
    wooId: "bacs",
  },
];
