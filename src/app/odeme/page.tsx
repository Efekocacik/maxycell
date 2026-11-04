import type { Metadata } from "next";
import { CheckoutForm } from "@/components/CheckoutForm";
import { cardMode } from "@/lib/iyzico";
import { orderMode } from "@/lib/orders";
import { sellerLine } from "@/data/company";
import { cardNeedsSingleLine, storeCardGateway, storePaymentMethods } from "@/lib/woostore";

// Private step of a purchase: out of search results (robots.txt keeps crawlers away as well).
export const metadata: Metadata = { title: "Ödeme", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: PageProps<"/odeme">) {
  const sp = await searchParams;
  const error = typeof sp.hata === "string" ? sp.hata : undefined;
  const mode = orderMode();
  const storeMethods = mode === "store-api" ? await storePaymentMethods() : [];
  const own = cardMode(); // hosted | onsite | simulate | off
  // When the store's gateway list can't be read (timeout, hiccup) the card option stays open: the order itself is
  // checked against the store's real gateways and answers with a clear message if card isn't offered.
  const storeCard = mode === "store-api" && (storeMethods.length === 0 || storeCardGateway(storeMethods) !== undefined);
  const card: "hosted" | "onsite" | "simulate" | "redirect" | "off" = own !== "off" ? own : storeCard ? "redirect" : "off";
  const available = mode === "store-api" && storeMethods.length
    ? { cod: storeMethods.includes("cod"), cod_card: storeMethods.includes("cod"), bacs: storeMethods.includes("bacs"), card: card !== "off" }
    : { cod: true, cod_card: true, bacs: true, card: card !== "off" };
  return <CheckoutForm available={available} cardMode={card} cardSingleLine={card === "redirect" && cardNeedsSingleLine} initialError={error} sellerLine={sellerLine} />;
}
