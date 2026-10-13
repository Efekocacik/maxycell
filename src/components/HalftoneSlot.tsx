"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ReactNode } from "react";

// The canvas code (and its work: rasterising the word, building thousands of dots) is only fetched and run
// when the footer is about to scroll into view, so it costs the first paint and the first interaction nothing.
const Halftone = dynamic(() => import("./ui/halftone-wordmark"), { ssr: false });

/** Deep trust blue, light blue-white dots that warm to a safe green where the pointer pushes them. */
const PALETTE = { background: "#071231", ink: "#e6eeff", warm: "#34d399" };

export function HalftoneSlot({ children }: { children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [gap, setGap] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        const w = window.innerWidth;
        setGap(w < 640 ? 4 : 5); // finer dots on small screens, where the word is smaller
      },
      { rootMargin: "700px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} className="relative h-[clamp(8rem,31vw,27rem)] overflow-hidden" data-testid="halftone-slot">
      {/* Shown until the canvas has drawn (and without JavaScript): the same word, quietly */}
      {/* Drawn from a pseudo-element: pure decoration, so it is not page text that contrast checks should read */}
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-[16%] select-none text-center text-[clamp(4.5rem,23vw,21rem)] font-extrabold leading-none tracking-[-0.05em] text-white/10 after:content-['maxycell']" />
      {gap > 0 && <Halftone wordmark="maxycell" palette={PALETTE} dotGap={gap} radius={gap > 4 ? 90 : 64} crop={0.1} grain={0.45} />}
      {children}
    </div>
  );
}
