/**
 * Store-wide commerce rules. Values can be overridden per deployment with public env vars so the
 * storefront estimate matches whichever WooCommerce store handles the orders:
 *   NEXT_PUBLIC_SHIPPING_FEE=120  NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD=0  NEXT_PUBLIC_COD_FEE=0
 * (threshold 0 disables free shipping). The checkout step always re-quotes server-side.
 */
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
    description: "Güvenli ödeme sayfasında 3D Secure ile ödeyin. Taksit seçenekleri mevcut.",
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
