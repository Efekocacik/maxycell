import { NextResponse } from "next/server";
import { cardMode, iyzicoConfigured } from "@/lib/iyzico";
import { orderMode } from "@/lib/orders";
import { getCatalog } from "@/lib/catalog";
import { companyIsPlaceholder } from "@/data/company";

export const dynamic = "force-dynamic";

/**
 * Deployment self-check. Safe to expose: reports which integrations are switched on, never secrets.
 *   GET /api/health  →  open it after changing Vercel env vars to confirm payments are live.
 */
export async function GET() {
  let catalog: { count: number; live: number } | { error: string };
  try {
    const products = await getCatalog();
    catalog = { count: products.length, live: products.filter((p) => p.wooId).length };
  } catch (err) {
    catalog = { error: (err as Error).message.slice(0, 120) };
  }
  const card = cardMode();
  const baseUrl = process.env.IYZICO_BASE_URL ?? "https://sandbox-api.iyzipay.com";
  const prodHost = baseUrl.includes("://api.iyzipay.com");
  const checks = {
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? null,
    orders: orderMode(),
    card,
    iyzico: { configured: iyzicoConfigured, environment: iyzicoConfigured ? (prodHost ? "production" : "sandbox") : null },
    simulation: process.env.IYZICO_SIMULATE === "1",
    legalInfoComplete: !companyIsPlaceholder,
    catalog,
  };
  const warnings: string[] = [];
  if (checks.simulation) warnings.push("IYZICO_SIMULATE=1 açık: kart ödemesi gerçek değil. Canlıda kapatın.");
  if (iyzicoConfigured && !prodHost) warnings.push("iyzico sandbox adresi kullanılıyor; canlı için IYZICO_BASE_URL=https://api.iyzipay.com.");
  if (!iyzicoConfigured) warnings.push("Kendi iyzico anahtarları yok: kart ödemesi mağazanın ödeme sayfasına yönlendirilir (varsa).");
  if (!checks.legalInfoComplete) warnings.push("Yasal sayfalardaki şirket bilgileri hâlâ [yer tutucu]; COMPANY_* değişkenlerini girin.");
  if (!process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https://www.")) warnings.push("NEXT_PUBLIC_SITE_URL https://www.maxycell.com.tr olmalı (3D Secure dönüşü bu adrese gelir).");
  return NextResponse.json({ ok: true, time: new Date().toISOString(), ...checks, warnings }, { headers: { "Cache-Control": "no-store" } });
}
