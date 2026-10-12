"use client";
import { useEffect } from "react";
import { useCart } from "@/store/cart";

/** Rehydrates the persisted cart after mount; avoids SSR/CSR mismatches on the badge and drawer. */
export function CartHydrator() {
  useEffect(() => {
    void useCart.persist.rehydrate();
  }, []);
  return null;
}
