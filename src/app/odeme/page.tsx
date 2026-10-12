import type { Metadata } from "next";
import { CheckoutForm } from "@/components/CheckoutForm";
import { iyzicoConfigured } from "@/lib/iyzico";

export const metadata: Metadata = { title: "Ödeme" };

export default async function Page({ searchParams }: PageProps<"/odeme">) {
  const sp = await searchParams;
  const error = typeof sp.hata === "string" ? sp.hata : undefined;
  return <CheckoutForm cardEnabled={iyzicoConfigured} initialError={error} />;
}
