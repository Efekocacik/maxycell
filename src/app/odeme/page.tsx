import type { Metadata } from "next";
import { CheckoutForm } from "@/components/CheckoutForm";

export const metadata: Metadata = { title: "Ödeme" };

export default function Page() {
  return <CheckoutForm />;
}
