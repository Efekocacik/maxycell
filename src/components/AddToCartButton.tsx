"use client";
import { useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, ShoppingBag } from "lucide-react";
import type { Product } from "@/lib/types";
import { useCart } from "@/store/cart";
import { useToast } from "@/store/toast";
import { duration, spring } from "@/lib/motion";
import { flyToCart } from "./FlyToCart";
import { cn } from "@/lib/utils";
import { packLabel } from "@/lib/packs";

interface Props {
  product: Product;
  quantity?: number;
  size?: "sm" | "lg";
  className?: string;
  openDrawer?: boolean;
  /** Pulse the button; reserve for the single primary action of a view. */
  pulse?: boolean;
}

/** Add to cart: press feedback, dot flies to the cart icon, label swaps to "Eklendi". */
export function AddToCartButton({ product, quantity = 1, size = "lg", className = "", openDrawer = true, pulse = false }: Props) {
  const add = useCart((s) => s.add);
  const open = useCart((s) => s.open);
  const push = useToast((s) => s.push);
  const [done, setDone] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const timer = useRef<number | undefined>(undefined);

  const onClick = () => {
    if (!product.inStock) return;
    add(product, quantity);
    setDone(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setDone(false), 1500);
    if (ref.current) flyToCart(ref.current.getBoundingClientRect());
    if (openDrawer) {
      window.setTimeout(open, 650);
    } else {
      push({ title: `${product.model} sepete eklendi`, description: `${quantity} × ${packLabel(product)}${(product.cards ?? 1) > 1 || product.countUnknown ? "" : " paket"}`, tone: "blue" });
    }
  };

  const pad = size === "sm" ? "!py-2.5 !px-4 text-sm" : "!py-4 !px-7 text-base";
  return (
    <motion.button
      ref={ref}
      type="button"
      onClick={onClick}
      disabled={!product.inStock}
      whileTap={{ scale: 0.97 }}
      transition={spring.pop}
      className={cn("btn btn-primary", pulse && product.inStock && "btn-pulse", pad, className)}
      aria-live="polite"
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={!product.inStock ? "out" : done ? "done" : "idle"}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: duration.micro }}
          className="inline-flex items-center gap-2"
        >
          {!product.inStock ? (product.comingSoon ? "Yakında" : "Stokta yok") : done ? <><Check size={18} /> Eklendi</> : <><ShoppingBag size={size === "sm" ? 16 : 18} /> Sepete Ekle</>}
        </motion.span>
      </AnimatePresence>
    </motion.button>
  );
}
