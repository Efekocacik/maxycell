"use client";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useCart } from "@/store/cart";
import { useToast } from "@/store/toast";
import { useHydrated } from "@/lib/useHydrated";
import { unavailableMessage } from "@/lib/availability";

/**
 * Rehydrates the persisted cart after mount; avoids SSR/CSR mismatches on the badge and drawer.
 * The stored lines are snapshots (price, stock) that can be days old, so once rehydrated, and again on the way into
 * /sepet and /odeme, they are checked against the live product feed. A line that can't be bought is flagged (the
 * cart page offers "Sepeti güncelle"); checkout is never reached with one: /odeme sends the customer back to /sepet.
 */
export function CartHydrator() {
  const hydrated = useHydrated();
  const pathname = usePathname();
  const router = useRouter();
  const refresh = useCart((s) => s.refresh);
  const unavailable = useCart((s) => s.unavailable);
  const push = useToast((s) => s.push);

  useEffect(() => {
    void useCart.persist.rehydrate();
  }, []);

  useEffect(() => {
    if (hydrated) void refresh();
  }, [hydrated, pathname, refresh]);

  const onCheckout = pathname === "/odeme";
  const flagged = unavailable.length > 0;
  useEffect(() => {
    if (!onCheckout || !flagged) return;
    push({ title: "Sepetinizi güncelleyin", description: unavailableMessage(useCart.getState().unavailable), tone: "red" });
    router.replace("/sepet");
  }, [onCheckout, flagged, push, router]);

  return null;
}
