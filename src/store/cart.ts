"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Product } from "@/lib/types";
import { applyAvailabilityTo, findUnavailable, type Unavailable } from "@/lib/availability";
import { shortName } from "@/lib/packs";

/** A cart line keeps a snapshot of the product, without the listing-only summary of the model's other packs. */
const snapshot = (product: Product): Product => {
  const copy = { ...product };
  delete copy.packInfo;
  return copy;
};

export interface CartItem {
  product: Product;
  quantity: number;
}

interface CartState {
  items: CartItem[];
  isOpen: boolean;
  lastAddedSku: string | null;
  /** Lines the live catalog (or a 409 from the server) says cannot be bought as they are. Not persisted. */
  unavailable: Unavailable[];
  add: (product: Product, quantity?: number) => void;
  remove: (sku: string) => void;
  setQuantity: (sku: string, quantity: number) => void;
  clear: () => void;
  /** Accept the update: remove lines that cannot be sold, lower the ones above what is left. Takes the `unavailable` list of a 409. */
  applyAvailability: (unavailable: Unavailable[]) => void;
  /** Flag a 409's lines without changing the cart yet (the customer confirms with "Sepeti güncelle"). */
  flagUnavailable: (unavailable: Unavailable[]) => void;
  /** Re-read stock and price of every line from /api/products. Throttled; `force` skips the throttle. */
  refresh: (force?: boolean) => Promise<void>;
  open: () => void;
  close: () => void;
  toggle: () => void;
}

const REFRESH_EVERY_MS = 15_000;
let refreshedAt = 0;
let inflight: Promise<void> | null = null;

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      isOpen: false,
      lastAddedSku: null,
      unavailable: [],
      add: (added, quantity = 1) =>
        set((s) => {
          const product = snapshot(added);
          const cap = product.maxQuantity ?? 99;
          const existing = s.items.find((i) => i.product.sku === product.sku);
          const items = existing
            ? s.items.map((i) => (i.product.sku === product.sku ? { product, quantity: Math.min(cap, i.quantity + quantity) } : i)) // fresh snapshot: the stored one may be days old
            : [...s.items, { product, quantity: Math.min(cap, quantity) }];
          return { items, lastAddedSku: product.sku };
        }),
      remove: (sku) => set((s) => ({ items: s.items.filter((i) => i.product.sku !== sku), unavailable: s.unavailable.filter((u) => u.sku !== sku) })),
      setQuantity: (sku, quantity) =>
        set((s) => ({
          items: quantity <= 0
            ? s.items.filter((i) => i.product.sku !== sku)
            : s.items.map((i) => (i.product.sku === sku ? { ...i, quantity: Math.min(i.product.maxQuantity ?? 99, quantity) } : i)),
          // A removed line, or one that was too many and is now within the limit, is no longer a problem.
          unavailable: s.unavailable.filter((u) => u.sku !== sku || (quantity > 0 && !(u.reason === "limited" && quantity <= (u.available ?? 0)))),
        })),
      clear: () => set({ items: [], unavailable: [] }),
      applyAvailability: (unavailable) =>
        set((s) => {
          // Flags the update did not cover (e.g. a refresh that ran meanwhile) stay.
          const handled = new Set(unavailable.map((u) => u.sku));
          return { items: applyAvailabilityTo(s.items, unavailable), unavailable: s.unavailable.filter((u) => !handled.has(u.sku)) };
        }),
      flagUnavailable: (unavailable) => set({ unavailable }),
      refresh: async (force = false) => {
        if (!get().items.length) {
          if (get().unavailable.length) set({ unavailable: [] });
          return;
        }
        if (inflight) return inflight;
        if (!force && Date.now() - refreshedAt < REFRESH_EVERY_MS) return;
        inflight = (async () => {
          try {
            const res = await fetch("/api/products", { headers: { Accept: "application/json" } });
            if (!res.ok) return; // keep what we know; the server still checks every line when the order is placed
            const live = ((await res.json()) as { products?: { sku: string; price: number; inStock: boolean; maxQuantity: number | null; comingSoon?: boolean }[] }).products;
            if (!Array.isArray(live)) return;
            refreshedAt = Date.now();
            const bySku = new Map(live.map((p) => [p.sku, p]));
            set((s) => {
              // Price and stock come from the feed; everything else on the line stays as the customer added it.
              const items = s.items.map((i) => {
                const l = bySku.get(i.product.sku);
                if (!l) return i;
                const product = { ...i.product, price: l.price, inStock: l.inStock, maxQuantity: l.maxQuantity ?? undefined, comingSoon: l.comingSoon || undefined };
                return { ...i, product };
              });
              const unavailable = findUnavailable(
                items.map((i) => ({ sku: i.product.sku, quantity: i.quantity, name: shortName(i.product) })),
                items.map((i) => i.product).filter((p) => bySku.has(p.sku)),
              );
              return { items, unavailable };
            });
          } catch {
            /* offline or the feed is down: the order endpoints check every line anyway */
          } finally {
            inflight = null;
          }
        })();
        return inflight;
      },
      open: () => set({ isOpen: true }),
      close: () => set({ isOpen: false }),
      toggle: () => set((s) => ({ isOpen: !s.isOpen })),
    }),
    {
      name: "maxycell-cart",
      partialize: (s) => ({ items: s.items }),
      // Hydrate after mount (see CartHydrator) so server and first client render match.
      skipHydration: true,
    },
  ),
);

export const selectCount = (s: CartState) => s.items.reduce((n, i) => n + i.quantity, 0);
export const selectSubtotal = (s: CartState) => s.items.reduce((n, i) => n + i.product.price * i.quantity, 0);
