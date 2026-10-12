"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Product } from "@/lib/types";

export interface CartItem {
  product: Product;
  quantity: number;
}

interface CartState {
  items: CartItem[];
  isOpen: boolean;
  lastAddedSku: string | null;
  add: (product: Product, quantity?: number) => void;
  remove: (sku: string) => void;
  setQuantity: (sku: string, quantity: number) => void;
  clear: () => void;
  open: () => void;
  close: () => void;
  toggle: () => void;
}

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      isOpen: false,
      lastAddedSku: null,
      add: (product, quantity = 1) =>
        set((s) => {
          const cap = product.maxQuantity ?? 99;
          const existing = s.items.find((i) => i.product.sku === product.sku);
          const items = existing
            ? s.items.map((i) => (i.product.sku === product.sku ? { ...i, quantity: Math.min(cap, i.quantity + quantity) } : i))
            : [...s.items, { product, quantity: Math.min(cap, quantity) }];
          return { items, lastAddedSku: product.sku };
        }),
      remove: (sku) => set((s) => ({ items: s.items.filter((i) => i.product.sku !== sku) })),
      setQuantity: (sku, quantity) =>
        set((s) => ({
          items: quantity <= 0
            ? s.items.filter((i) => i.product.sku !== sku)
            : s.items.map((i) => (i.product.sku === sku ? { ...i, quantity: Math.min(i.product.maxQuantity ?? 99, quantity) } : i)),
        })),
      clear: () => set({ items: [] }),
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
