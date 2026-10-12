"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ease } from "@/lib/motion";

interface Flight {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  size: number;
}

export const FLY_EVENT = "mxc:fly";
export interface FlyDetail {
  rect: DOMRect;
}

/** Fire from any add-to-cart button: a dot leaves the button and lands on the cart icon. */
export function flyToCart(rect: DOMRect) {
  window.dispatchEvent(new CustomEvent<FlyDetail>(FLY_EVENT, { detail: { rect } }));
}

let seq = 0;

/** Renders the flights. Mounted once in the layout; skipped entirely for reduced motion. */
export function FlyToCart() {
  const reduced = useReducedMotion();
  const [flights, setFlights] = useState<Flight[]>([]);

  useEffect(() => {
    if (reduced) return;
    const onFly = (e: Event) => {
      const { rect } = (e as CustomEvent<FlyDetail>).detail;
      const cart = document.querySelector<HTMLElement>("[data-cart-button]")?.getBoundingClientRect();
      if (!cart) return;
      const size = 14;
      const x = rect.left + rect.width / 2 - size / 2;
      const y = rect.top + rect.height / 2 - size / 2;
      const dx = cart.left + cart.width / 2 - size / 2 - x;
      const dy = cart.top + cart.height / 2 - size / 2 - y;
      setFlights((f) => [...f, { id: ++seq, x, y, dx, dy, size }]);
    };
    window.addEventListener(FLY_EVENT, onFly);
    return () => window.removeEventListener(FLY_EVENT, onFly);
  }, [reduced]);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[70]">
      <AnimatePresence>
        {flights.map((f) => (
          <motion.span
            key={f.id}
            className="absolute rounded-full bg-blue-glow shadow-[0_0_18px_4px_rgba(90,169,255,0.6)]"
            style={{ left: f.x, top: f.y, width: f.size, height: f.size }}
            initial={{ x: 0, y: 0, scale: 1.4, opacity: 1 }}
            animate={{ x: f.dx, y: [0, f.dy * 0.35 - 70, f.dy], scale: 0.5, opacity: [1, 1, 0.9] }}
            transition={{ duration: 0.7, ease: ease.out }}
            onAnimationComplete={() => setFlights((all) => all.filter((x) => x.id !== f.id))}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}
