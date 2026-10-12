import { NextResponse } from "next/server";
import { getCatalog } from "@/lib/catalog";
import { orderMode } from "@/lib/orders";

export async function GET() {
  const products = await getCatalog();
  return NextResponse.json({ source: orderMode(), count: products.length, products });
}
