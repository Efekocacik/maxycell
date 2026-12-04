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
import { cpanelDataDir } from "./data-dir.mjs";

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
// The live package writes DATA_DIR=/home/<CPANEL_USER>/maxycell-data when only CPANEL_USER is given (scripts/data-dir.mjs,
// the same rule package:cpanel applies), so --prod checks that value. Locally the app reads DATA_DIR only.
const derivedDataDir = prod ? cpanelDataDir(merged) : undefined;
if (derivedDataDir) merged.DATA_DIR = derivedDataDir;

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
// Mirrors src/lib/env.ts: sandbox keys on the live site are ignored (card stays off) unless IYZICO_ALLOW_SANDBOX_ON_LIVE=1.
const hasKeys = set("IYZICO_API_KEY") && set("IYZICO_SECRET_KEY");
const izBase = merged.IYZICO_BASE_URL?.trim() || "https://sandbox-api.iyzipay.com";
const sandbox = hasKeys && (merged.IYZICO_API_KEY.trim().startsWith("sandbox-") || merged.IYZICO_SECRET_KEY.trim().startsWith("sandbox-") || !izBase.includes("://api.iyzipay.com"));
const sandboxBlocked = prod && sandbox && merged.IYZICO_ALLOW_SANDBOX_ON_LIVE?.trim() !== "1";
const card = sandboxBlocked
  ? "iyzico KAPALI (canlıda sandbox anahtarı yok sayılır; anahtarsız gibi davranır)"
  : hasKeys
    ? `iyzico (sitede, ${sandbox ? (prod ? "TEST anahtarı, siparişler askıda" : "sandbox") : "canlı"})`
    : merged.IYZICO_SIMULATE === "1" && !prod
      ? "simülasyon"
      : set("WOO_URL")
        ? "mağazanın ödeme sayfası"
        : "kapalı";
const dataDir = derivedDataDir ? "CPANEL_USER'dan: /home/<CPANEL_USER>/maxycell-data" : set("DATA_DIR") ? "DATA_DIR tanımlı" : "DATA_DIR yok (kayıtlar uygulama klasöründeki .data içinde)";
const reconcile = !hasKeys ? "gerekmez (kart anahtarı yok)" : set("RECONCILE_TOKEN") ? "jeton tanımlı" : set("HEALTH_TOKEN") ? "HEALTH_TOKEN kullanılır" : "JETON YOK (cron çalışmaz)";

console.log(`Dosyalar : ${used.join(", ") || "(yok, yalnızca kabuk değişkenleri)"}`);
console.log(`Kurallar : ${prod ? "CANLI" : "geliştirme"}`);
console.log(`Sipariş  : ${woo}`);
console.log(`Kart     : ${card}`);
console.log(`Veri     : ${dataDir}`);
console.log(`Uzlaştırma: ${reconcile}\n`);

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
