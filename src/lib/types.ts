export type CategorySlug = "lityum-dugme" | "alkalin-dugme" | "ozel-alkalin";

export type Chemistry = "Lityum" | "Alkalin";

/** A mixed set holds both chemistries (e.g. 27A alkaline + CR2430 lithium). */
export type ProductChemistry = Chemistry | "Karışık";

/** One model inside a mixed set, with its own figures: a set has no single capacity or size of its own. */
export interface SetPart {
  model: string;
  /** Pieces of this model in the set; undefined while nobody has confirmed the contents. */
  count?: number;
  chemistry: Chemistry;
  voltage: string;
  diameterMm: number;
  heightMm: number;
  capacityMah: number;
}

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
  chemistry: ProductChemistry;
  voltage: string;
  /** Pieces in one pack. A placeholder, never shown, while `countUnknown` is set. */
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
  /**
   * Multi-card packs (every model; the mixed sets have none). Every pack of a model is its own product with its own
   * SKU and its own store product (bound by the store's KD-MAXY SKU or a hand-set id), shares the model's slug (one
   * product page, one set of photos) and carries the model slug in `group`. A set has none of these fields: one
   * option, no selector.
   */
  group?: string;
  /** Cards in this pack: 1 is the single card the model always had, 2–5 are the packs. */
  cards?: number;
  /** Pieces on one card (6 for CR, 12 for AG, 5 for 23A / 27A / LR1 / 4LR44); `packSize` = cards × piecesPerCard. */
  piecesPerCard?: number;
  /** Set by getCatalog() on a model's listing face (its 1-card product) when the model comes in several packs. */
  packInfo?: PackInfo;
  /** A fixed mixed set (e.g. CR2032 + CR2025 + CR2016): one option, no pack selector. */
  set?: boolean;
  /** What a mixed set holds, model by model: the product page lists these instead of one capacity / size / equivalents. */
  contents?: SetPart[];
  /**
   * Nobody has confirmed how many pieces this set holds (it is not on the store yet): no count is shown anywhere and
   * `packSize` is a placeholder. When the store product is bound (WOO_ID_OVERRIDES) and its title names a count
   * ("… – 4 Adet"), mergeWooIntoCatalog takes the count from there and clears the flag.
   */
  countUnknown?: boolean;
  /**
   * The photos are a drawn stand-in (scripts/render-placeholder-images.mjs), not the real pack: the product page says
   * so under the gallery. Remove the flag once real photos replace the files.
   */
  representativeImage?: boolean;
}

/** What a listing needs to know about all packs of a model (see getCatalog). */
export interface PackInfo {
  /** Pack options shown in the selector (1–5 cards), "Yakında" ones included. */
  options: number;
  /** Options that exist on the store (in stock or not). 0 = the whole model is "Yakında". */
  sellable: number;
  /** At least one option can be bought right now. */
  inStock: boolean;
  /** Lowest price among the options that can be bought (else among the sellable ones); undefined when none is sellable. */
  fromPrice?: number;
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
