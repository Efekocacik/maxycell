"use client";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
/** True only after hydration; use to avoid SSR/client mismatches on persisted stores. */
export const useHydrated = () => useSyncExternalStore(subscribe, () => true, () => false);
