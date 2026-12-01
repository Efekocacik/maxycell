import type { Metadata } from "next";
import { CartPage } from "@/components/CartPage";

// A visitor's own cart: out of search results (robots.txt keeps crawlers away as well).
export const metadata: Metadata = { title: "Sepet", robots: { index: false, follow: false } };

export default function Page() {
  return <CartPage />;
}
