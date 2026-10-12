"use client";
import { useSyncExternalStore } from "react";
import { useCart } from "@/store/cart";

const subscribe = (cb: () => void) => useCart.persist.onFinishHydration(cb);
const snapshot = () => useCart.persist.hasHydrated();
const serverSnapshot = () => false;

/** True once the persisted cart has been rehydrated on the client. */
export const useHydrated = () => useSyncExternalStore(subscribe, snapshot, serverSnapshot);
