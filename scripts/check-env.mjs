#!/usr/bin/env node
// Validates the environment against the same rules the live site uses (src/lib/envRules.ts).
//
//   npm run env:check                       .env + .env.local + shell variables, development rules
//   npm run env:check -- --prod             same values, live-site rules (stricter)
//   npm run env:check -- --file .env.vercel --prod
//
// Prints variable NAMES and fixes only, never values. Exit code 1 when something blocks going live.
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

const args = process.argv.slice(2);
const prod = args.includes("--prod");
const fileArgs = args.flatMap((a, i) => (a === "--file" ? [args[i + 1]] : []));

function parse(text) {
  const out = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, "");
    out[m[1]] = v;
  }
  return out;
}

const files = fileArgs.length ? fileArgs : prod ? ["deploy/production.env", ".env.production.local"] : [".env", ".env.local"];
const merged = {};
const used = [];
for (const f of files) {
  const p = resolve(process.cwd(), f);
  if (existsSync(p)) {
    Object.assign(merged, parse(readFileSync(p, "utf8")));
    used.push(f);
  }
}
Object.assign(merged, process.env); // real environment wins, like at runtime

// Files with secrets must be readable by their owner only (other accounts on a shared host could read them otherwise).
const fileIssues = [];
if (process.platform !== "win32") {
  for (const f of used.filter((u) => /(^|\/)\.env(\.[a-z]+)?\.local$|(^|\/)\.env$/.test(u))) {
    const mode = statSync(resolve(process.cwd(), f)).mode & 0o777;
    if (mode & 0o077) fileIssues.push({ level: "warn", key: f, message: `Dosya izni ${mode.toString(8)}: diğer kullanıcılar okuyabilir. \`chmod 600 ${f}\` yapın.` });
  }
}

let rules;
try {
  rules = await import(new URL("../src/lib/envRules.ts", import.meta.url));
} catch (err) {
  console.error("src/lib/envRules.ts yüklenemedi (Node 22.18+ gerekir):", err.message);
  process.exit(2);
}
const issues = [...rules.checkEnv(merged, { production: prod }), ...fileIssues];

const set = (k) => Boolean(merged[k]?.trim());
const woo = set("WOO_URL") ? (set("WOO_CONSUMER_KEY") && set("WOO_CONSUMER_SECRET") ? "woocommerce (REST anahtarlı)" : "store-api (anahtarsız)") : "local (paketli katalog)";
const card = set("IYZICO_API_KEY") && set("IYZICO_SECRET_KEY") ? "iyzico (sitede)" : merged.IYZICO_SIMULATE === "1" && !prod ? "simülasyon" : set("WOO_URL") ? "mağazanın ödeme sayfası" : "kapalı";

console.log(`Dosyalar : ${used.join(", ") || "(yok, yalnızca kabuk değişkenleri)"}`);
console.log(`Kurallar : ${prod ? "CANLI" : "geliştirme"}`);
console.log(`Sipariş  : ${woo}`);
console.log(`Kart     : ${card}\n`);

if (!issues.length) {
  console.log("✔ Sorun yok.");
} else {
  for (const i of issues.filter((x) => x.level === "error")) console.log(`✘ ${i.key}\n    ${i.message}`);
  for (const i of issues.filter((x) => x.level === "warn")) console.log(`! ${i.key}\n    ${i.message}`);
}
const errors = issues.filter((i) => i.level === "error").length;
console.log(`\n${errors} hata, ${issues.length - errors} uyarı`);
if (prod) console.log("Not: Vercel'deki 'sensitive' değişkenler dışarı çekilemez; canlı durumu `npm run health` ile (HEALTH_TOKEN) görün.");
process.exit(errors ? 1 : 0);
