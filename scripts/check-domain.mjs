#!/usr/bin/env node
// Is the domain live? Resolves DNS (Google DoH), requests both hosts over HTTPS, checks the apex→www redirect
// and the /api/health self-check.   node scripts/check-domain.mjs [domain]   (default maxycell.com.tr)
const domain = process.argv[2] ?? "maxycell.com.tr";
const www = `www.${domain}`;
const doh = async (name, type) => {
  const r = await fetch(`https://dns.google/resolve?name=${name}&type=${type}`).then((x) => x.json()).catch(() => ({}));
  return { status: r.Status, answers: (r.Answer ?? []).map((a) => a.data) };
};
const ok = (b) => (b ? "✔" : "✘");

const ns = await doh(domain, "NS");
const a = await doh(domain, "A");
const wwwA = await doh(www, "A");
const wwwCname = await doh(www, "CNAME");
console.log(`NS    ${ok(ns.answers.length)}  ${ns.answers.join(", ") || "(yok: DNS bölgesi açılmamış)"}`);
console.log(`A     ${ok(a.answers.length)}  ${domain} → ${a.answers.join(", ") || "(kayıt yok)"}`);
console.log(`WWW   ${ok(wwwA.answers.length || wwwCname.answers.length)}  ${www} → ${[...wwwCname.answers, ...wwwA.answers].join(", ") || "(kayıt yok)"}`);

const probe = async (url) => {
  try {
    const r = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(10000) });
    return `${r.status}${r.headers.get("location") ? " → " + r.headers.get("location") : ""}`;
  } catch (e) {
    return `ulaşılamadı (${e.cause?.code ?? e.message})`;
  }
};
console.log(`HTTPS ${www}  ${await probe(`https://${www}/`)}`);
console.log(`HTTPS ${domain}  ${await probe(`https://${domain}/`)}   (beklenen: 308 → https://${www}/)`);

try {
  const { existsSync, readFileSync } = await import("node:fs");
  let token = process.env.HEALTH_TOKEN;
  for (const file of [".env.production.local", ".env.local"]) {
    if (!token && existsSync(file)) token = readFileSync(file, "utf8").match(/^HEALTH_TOKEN=(.+)$/m)?.[1]?.trim();
  }
  const h = await fetch(`https://${www}/api/health`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, signal: AbortSignal.timeout(10000) }).then((r) => r.json());
  if (!h.time) console.log("\nSağlık: site yanıt veriyor. Ayrıntı için HEALTH_TOKEN gerekir (.env.production.local).");
  else {
    console.log(`\nSağlık: sipariş=${h.orders} kart=${h.card} iyzico=${h.iyzico?.environment ?? "yok"} yasalBilgi=${h.legalInfoComplete ? "tam" : "eksik"}`);
    for (const w of h.warnings ?? []) console.log("  ! " + w);
  }
} catch {
  console.log("\nSağlık: site bu alan adından henüz yanıt vermiyor.");
}
