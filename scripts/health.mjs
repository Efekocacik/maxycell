#!/usr/bin/env node
// Reads the protected /api/health report of a running site.
//   HEALTH_TOKEN=... npm run health                       → https://www.maxycell.com.tr
//   HEALTH_TOKEN=... npm run health -- http://localhost:3000
// HEALTH_TOKEN is read from .env.production.local, then .env.local, when not exported. The token travels in a header, never in the URL.
import { existsSync, readFileSync } from "node:fs";

let token = process.env.HEALTH_TOKEN;
for (const file of [".env.production.local", ".env.local"]) {
  if (!token && existsSync(file)) token = readFileSync(file, "utf8").match(/^HEALTH_TOKEN=(.+)$/m)?.[1]?.trim().replace(/^["']|["']$/g, "");
}
const base = (process.argv[2] ?? "https://www.maxycell.com.tr").replace(/\/$/, "");
if (!token) {
  console.error("HEALTH_TOKEN yok. .env.local'a ekleyin ya da: HEALTH_TOKEN=... npm run health");
  process.exit(2);
}
const res = await fetch(`${base}/api/health`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) }).catch((e) => {
  console.error("Ulaşılamadı:", e.cause?.code ?? e.message);
  process.exit(1);
});
const body = await res.json().catch(() => ({}));
if (body.ok === false && !body.time) {
  console.error("SİTE AYARSIZ: siparişler ve kartla ödeme kapalı. Ana klasörde maxycell-ayarlar.env yok (docs/veridyen-kurulum.md bölüm 5), Restart edin.");
  process.exit(1);
}
if (!body.time) {
  console.error(`Ayrıntı alınamadı (HTTP ${res.status}). Jeton yanlış ya da bu sürümde HEALTH_TOKEN tanımlı değil.`);
  process.exit(1);
}
console.log(`Site      ${body.siteUrl}`);
console.log(`Ayarlar   ${body.settings ?? "?"}${body.ok === false ? "   SİPARİŞLER KAPALI (mağaza bağlantısı yok)" : ""}`);
console.log(`Sipariş   ${body.orders}`);
const iz = body.iyzico ?? {};
const izState = iz.sandboxBlocked ? "TEST anahtarı canlıda yok sayılıyor, sitede iyzico KAPALI" : iz.sandboxOnLive ? "TEST anahtarı canlıda açık (siparişler askıda, göndermeyin)" : (iz.environment ?? "yok");
console.log(`Kart      ${body.card}   iyzico: ${izState}`);
console.log(`Uzlaştırma ${body.reconcile?.tokenConfigured ? "jeton tanımlı (cron çağırabilir)" : "jeton YOK (uç nokta kapalı)"}`);
console.log(`Katalog   ${body.catalog?.error ?? `${body.catalog?.count} ürün, ${body.catalog?.live} mağazaya bağlı${body.catalog?.inStock !== undefined ? `, ${body.catalog.inStock} satın alınabilir` : ""}`}`);
const cat = body.catalog ?? {};
if (cat.packs) console.log(`Paketler  ${cat.packs.total} paket, ${cat.packs.bound} mağazaya bağlı (${cat.packs.boundByStoreSku ?? 0} tanesi KD-MAXY SKU'suyla), ${cat.packs.inStock} satın alınabilir`);
if (cat.unboundSkus?.length) console.log(`  ! Mağazada ürünü olmayan tek kart / set ("Yakında"): ${cat.unboundSkus.join(", ")}`);
for (const sku of cat.packs?.missing ?? []) console.log(`  ! Elle yazılan mağaza kimliği mağazada yok ("Yakında"): ${sku}`);
for (const c of cat.packs?.conflicts ?? []) console.log(`  ! Aynı mağaza kimliği iki SKU'ya yazılmış: ${c.sku} → ${c.id} (zaten ${c.boundTo})`);
// Store products whose KD-MAXY SKU names a site SKU but were not bound, and store Maxycell products the site does not know.
const WHY = { title_contradicts: "başlıktaki adet SKU ile çelişiyor", override: "site SKU'su elle başka ürüne bağlı", duplicate: "aynı site SKU'sunu başka ürün de gösteriyor" };
for (const i of cat.storeSkuIssues ?? []) console.log(`  ! Bağlanmadı: mağaza #${i.id} ${i.storeSku} → ${i.sku}: ${WHY[i.reason] ?? i.reason}${i.boundTo ? ` (bağlı olan: #${i.boundTo})` : ""} · "${i.name}"`);
if (cat.unmatchedStoreCount) console.log(`  ! Hiçbir site SKU'suna bağlı olmayan ${cat.unmatchedStoreCount} mağaza ürünü:`);
for (const u of cat.unmatchedStoreProducts ?? []) console.log(`      #${u.id}  ${u.sku || "(SKU yok)"}  ${u.name}`);
console.log(`Yasal     ${body.legalInfoComplete ? "tam" : "eksik (yer tutucu)"}`);
console.log(`Çerez imzası ${body.orderCookieSecret ? "tanımlı" : "YOK"}   Privé kaydı: ${body.membershipStorage}`);
for (const w of body.warnings ?? []) console.log("  ! " + w);
