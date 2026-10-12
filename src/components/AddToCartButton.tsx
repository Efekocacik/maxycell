"use client";
import { useRef, useState } from "react";
import { gsap } from "@/lib/gsap";
import { Check, ShoppingBag, Zap } from "lucide-react";
import type { Product } from "@/lib/types";
import { useCart } from "@/store/cart";
import { useToast } from "@/store/toast";

interface Props {
  product: Product;
  quantity?: number;
  size?: "sm" | "lg";
  className?: string;
  openDrawer?: boolean;
}

/** Blue, glowing add-to-cart button with a GSAP "charge" burst on click. */
export function AddToCartButton({ product, quantity = 1, size = "lg", className = "", openDrawer = true }: Props) {
  const add = useCart((s) => s.add);
  const open = useCart((s) => s.open);
  const push = useToast((s) => s.push);
  const [done, setDone] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const burst = useRef<HTMLSpanElement>(null);

  const onClick = () => {
    if (!product.inStock) return;
    add(product, quantity);
    setDone(true);
    const el = ref.current;
    if (el) {
      gsap.timeline()
        .to(el, { scale: 0.94, duration: 0.1 })
        .to(el, { scale: 1, duration: 0.5, ease: "elastic.out(1, 0.4)" });
    }
    if (burst.current) {
      gsap.fromTo(burst.current, { scale: 0.2, opacity: 0.9 }, { scale: 2.6, opacity: 0, duration: 0.7, ease: "power2.out" });
    }
    push({ title: `${product.model} sepete eklendi`, description: `${quantity} × ${product.packSize}'li paket`, tone: "blue" });
    if (openDrawer) setTimeout(open, 350);
    setTimeout(() => setDone(false), 1600);
  };

  const pad = size === "sm" ? "!py-2.5 !px-4 text-sm" : "!py-4 !px-7 text-base";
  return (
    <button ref={ref} type="button" onClick={onClick} disabled={!product.inStock} className={`btn btn-primary ${pad} ${className}`} aria-live="polite">
      <span ref={burst} className="absolute inset-0 rounded-full bg-blue-glow/60 pointer-events-none opacity-0" />
      {!product.inStock ? (
        <>Stokta yok</>
      ) : done ? (
        <><Check size={18} /> Eklendi</>
      ) : (
        <>{size === "sm" ? <Zap size={16} /> : <ShoppingBag size={18} />} Sepete Ekle</>
      )}
    </button>
  );
}
