export type CategorySlug = "lityum-dugme" | "alkalin-dugme" | "ozel-alkalin";

export type Chemistry = "Lityum" | "Alkalin";

export interface Category {
  slug: CategorySlug;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  /** Brand accent used for this family (matches the packaging header colour). */
  accent: "blue" | "red" | "green";
  voltage: string;
}

export interface ProductSpec {
  diameterMm: number;
  heightMm: number;
  capacityMah: number;
  weightG?: number;
  tempRange: string;
}

export interface Product {
  id: string;
  slug: string;
  sku: string;
  model: string;
  name: string;
  category: CategorySlug;
  chemistry: Chemistry;
  voltage: string;
  packSize: number;
  /** Price of one blister pack in TRY (KDV dahil). */
  price: number;
  compareAtPrice?: number;
  equivalents: string[];
  spec: ProductSpec;
  uses: string[];
  highlights: string[];
  description: string;
  images: { front: string; back: string };
  featured?: boolean;
  inStock: boolean;
  /** Units the remote store will sell right now (undefined = not limited). */
  maxQuantity?: number;
  /** WooCommerce product id, filled when the storefront is bound to a store. */
  wooId?: number;
  /**
   * Set by getCatalog() only when the store answered and has no product for this model: shown as "Yakında",
   * without price, offer or search indexing. Never set when the catalog fell back to the bundled data.
   */
  comingSoon?: boolean;
}

export interface CartLine {
  product: Product;
  quantity: number;
}

export type PaymentMethod = "cod" | "cod_card" | "bacs" | "card";

export interface CheckoutPayload {
  customer: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  };
  address: {
    line1: string;
    district: string;
    city: string;
    postcode?: string;
    note?: string;
  };
  payment: PaymentMethod;
  lines: { sku: string; quantity: number }[];
}

export interface Quote {
  subtotal: number;
  shipping: number;
  shippingLabel: string;
  fees: number;
  total: number;
  source: "local" | "store-api";
}

export interface OrderSummary {
  id: string;
  number: string;
  status: string;
  total: number;
  payment: PaymentMethod;
  createdAt: string;
  source: "woocommerce" | "store-api" | "local";
  paymentRef?: string;
  /** WooCommerce order key (store-api orders), lets the confirmation page re-read the order. */
  orderKey?: string;
  /** Hosted payment page to send the customer to (card payments). */
  redirectUrl?: string;
  shipping?: number;
  fees?: number;
  lines: { sku: string; name: string; quantity: number; unitPrice: number }[];
  customer: CheckoutPayload["customer"];
  address: CheckoutPayload["address"];
}
