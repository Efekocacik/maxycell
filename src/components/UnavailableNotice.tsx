"use client";
import { TriangleAlert } from "lucide-react";
import { useCart } from "@/store/cart";
import { unavailableMessage } from "@/lib/availability";
import { cn } from "@/lib/utils";

/**
 * Tells the customer which cart lines can't be bought as they are (out of stock, not sold, more than what is left)
 * and offers the one-click fix. Fed by the cart store: the live stock check and the 409 answers of the order APIs
 * both end up in `unavailable`.
 */
export function UnavailableNotice({ className }: { className?: string }) {
  const unavailable = useCart((s) => s.unavailable);
  const apply = useCart((s) => s.applyAvailability);
  if (!unavailable.length) return null;
  return (
    <div role="alert" className={cn("rounded-2xl bg-red-soft p-4 text-sm", className)}>
      <p className="flex items-center gap-2 font-semibold"><TriangleAlert size={16} className="shrink-0 text-red" aria-hidden /> Sepetinizde satın alınamayan ürün var</p>
      <p className="mt-1.5 leading-relaxed text-ink-2">{unavailableMessage(unavailable)}</p>
      <button type="button" onClick={() => apply(unavailable)} className="btn btn-primary mt-3 !px-5 !py-2.5 text-sm">Sepeti güncelle</button>
    </div>
  );
}
