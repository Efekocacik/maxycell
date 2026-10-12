"use client";
import { useEffect } from "react";
import { ScrollTrigger } from "@/lib/gsap";

/** Refreshes ScrollTrigger after fonts/images settle. Plugins register in lib/gsap. */
export function GsapProvider() {
  useEffect(() => {
    const id = window.setTimeout(() => ScrollTrigger.refresh(), 400);
    return () => window.clearTimeout(id);
  }, []);
  return null;
}
