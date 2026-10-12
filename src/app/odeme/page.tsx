import type { Metadata } from "next";
import { CheckoutForm } from "@/components/CheckoutForm";
import { iyzicoConfigured } from "@/lib/iyzico";
import { orderMode } from "@/lib/orders";
import { storePaymentMethods, STORE_CARD_GATEWAY } from "@/lib/woostore";

export const metadata: Metadata = { title: "Ödeme" };

export default async function Page({ searchParams }: PageProps<"/odeme">) {
  const sp = await searchParams;
  const error = typeof sp.hata === "string" ? sp.hata : undefined;
  const mode = orderMode();
  const storeMethods = mode === "store-api" ? await storePaymentMethods() : [];
  const cardEnabled = iyzicoConfigured || (mode === "store-api" && storeMethods.includes(STORE_CARD_GATEWAY));
  const available = mode === "store-api" && storeMethods.length
    ? { cod: storeMethods.includes("cod"), cod_card: storeMethods.includes("cod"), bacs: storeMethods.includes("bacs"), card: cardEnabled }
    : { cod: true, cod_card: true, bacs: true, card: cardEnabled };
  return <CheckoutForm available={available} initialError={error} />;
}
