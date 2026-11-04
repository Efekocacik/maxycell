"use client";
import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

const subscribe = (notify: () => void) => {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
};

/**
 * The visitor's reduced-motion setting, safe for markup that depends on it.
 * motion's useReducedMotion reads the media query during the first client render, so a visitor with reduced motion gets
 * a different tree than the server sent (hydration error #418). Here the server snapshot is always false: hydration
 * matches the server HTML, then React re-renders once with the real value.
 */
export const usePrefersReducedMotion = () => useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
