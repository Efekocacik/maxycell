import { NextResponse } from "next/server";
import { getCatalog } from "@/lib/catalog";
import { wooConfigured } from "@/lib/woocommerce";

export async function GET() {
  const products = await getCatalog();
  return NextResponse.json({ source: wooConfigured ? "woocommerce" : "local", count: products.length, products });
}
