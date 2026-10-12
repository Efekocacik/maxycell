/** Store-wide commerce rules. Adjust here; the cart, checkout and API all read from this file. */
export const FREE_SHIPPING_THRESHOLD = 500;
export const SHIPPING_FEE = 59.9;
/** Extra service fee charged by the courier for cash / card on delivery. */
export const COD_FEE = 24.9;

export const shippingFor = (subtotal: number) =>
  subtotal >= FREE_SHIPPING_THRESHOLD || subtotal === 0 ? 0 : SHIPPING_FEE;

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
    description: "iyzico güvenli ödeme sayfasında 3D Secure ile ödeyin. Taksit seçenekleri mevcut.",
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
