"use client";
import { useSyncExternalStore } from "react";
import { INTRO_DONE_EVENT } from "./intro";

const subscribe = (onChange: () => void) => {
  window.addEventListener(INTRO_DONE_EVENT, onChange);
  return () => window.removeEventListener(INTRO_DONE_EVENT, onChange);
};

/** True while the opening animation is covering the page; the hero waits for it before its own entrance. */
export const useIntroPending = () =>
  useSyncExternalStore(subscribe, () => document.documentElement.hasAttribute("data-intro"), () => false);
