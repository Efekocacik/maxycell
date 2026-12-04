#!/usr/bin/env node
// Builds a ready-to-upload package for cPanel "Setup Node.js App" (Veridyen NodeJS Hosting; works the same on any
// Passenger/Node host, a VPS with PM2, or Docker).
//
//   npm run package:cpanel                     production package → dist/maxycell-cpanel.zip + dist/RUNTIME-ENV.txt
//   npm run package:cpanel -- --test-build     same pipeline for localhost (used by the end-to-end check)
//   npm run package:cpanel -- --skip-build     re-assemble from the last build
//
// Inputs, lowest to highest priority:  deploy/production.env  <  .env.production.local (git-ignored)  <  shell variables
// The zip never contains secrets. Secrets go to dist/RUNTIME-ENV.txt, which you paste into the cPanel Node.js app screen.
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, appendFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import os from "node:os";
import { join, resolve } from "node:path";
import { installIyzipayTree, smokeIyzipay } from "./iyzipay-bundle.mjs";
import { cpanelDataDir } from "./data-dir.mjs";

const root = resolve(import.meta.dirname, "..");
const args = new Set(process.argv.slice(2));
const testBuild = args.has("--test-build");
const skipBuild = args.has("--skip-build");
const dist = join(root, "dist");
const out = join(dist, "cpanel");
const say = (m) => console.log(m);
const fail = (m) => {
  console.error(`\n✘ ${m}`);
  process.exit(1);
};

function parse(file) {
  const vars = {};
  if (!existsSync(file)) return vars;
  for (const raw of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = raw.trim().match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m || raw.trim().startsWith("#")) continue;
    let v = m[2].trim();
    if (v.length >= 2 && ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))) v = v.slice(1, -1);
    // Unquoted values may carry a trailing "  # note", as in dotenv; read the same way as env:check and the live loader
    // (scripts/cpanel-settings.cjs) so all three see the same value. A # without a space before it is part of the value.
    else v = v.replace(/\s+#.*$/, "");
    vars[m[1]] = v;
  }
  return vars;
}

const prodLocalFile = join(root, ".env.production.local");
const localFile = join(root, ".env.local");
const layered = { ...parse(join(root, "deploy/production.env")), ...parse(prodLocalFile) };
const get = (k) => (process.env[k] !== undefined && process.env[k] !== "" ? process.env[k] : layered[k]) || undefined;

// ── secrets that must stay stable between packages (a new cookie secret would sign every customer out of their receipts)
function ensureSecret(key, make, fallbackFile) {
  const existing = get(key) ?? (fallbackFile ? parse(fallbackFile)[key] : undefined);
  if (existing) {
    if (!layered[key] && !process.env[key]) appendFileSync(prodLocalFile, `${key}=${existing}\n`);
    return existing;
  }
  const value = make();
  appendFileSync(prodLocalFile, `${key}=${value}\n`);
  return value;
}
if (!existsSync(prodLocalFile)) writeFileSync(prodLocalFile, "# Canlı yayın değerleri. Git'e girmez, kimseyle paylaşmayın.\n", { mode: 0o600 });
const cookieSecret = ensureSecret("ORDER_COOKIE_SECRET", () => randomBytes(32).toString("hex"));
const healthToken = ensureSecret("HEALTH_TOKEN", () => randomBytes(24).toString("hex"), localFile);
layered.ORDER_COOKIE_SECRET = cookieSecret;
layered.HEALTH_TOKEN = healthToken;

// ── validate with the same rules the live site applies
const runtimeKeys = ["WOO_URL", "WOO_CONSUMER_KEY", "WOO_CONSUMER_SECRET", "WOO_STORE_CARD_GATEWAY", "TRUSTED_PROXY_HOPS", "TRUST_X_REAL_IP", "ORDER_HOURLY_CAP", "WOO_CHECKOUT_PATH", "DEALER_WEBHOOK_URL", "IYZICO_API_KEY", "IYZICO_SECRET_KEY", "IYZICO_BASE_URL", "IYZICO_CHECKOUT", "IYZICO_ALLOW_SANDBOX_ON_LIVE", "RECONCILE_TOKEN", "MEMBERSHIP_WEBHOOK_URL", "DATA_DIR", "COMPANY_LEGAL_NAME", "COMPANY_TAX_OFFICE", "COMPANY_TAX_NO", "COMPANY_MERSIS", "COMPANY_ADDRESS", "COMPANY_EMAIL", "COMPANY_PHONE", "COMPANY_WHATSAPP", "COMPANY_KEP", "COMPANY_IBAN", "COMPANY_IBAN_HOLDER", "COMPANY_BANK_NAME"];
// Owner screen (/yonetim) settings: runtime only, deliberately NOT passed to `next build` (nothing at build time needs them).
const adminKeys = ["ADMIN_USERS", "ADMIN_SESSION_SECRET", "WOO_ADMIN_KEY", "WOO_ADMIN_SECRET", "WOO_ADMIN_WRITE", "SENTOS_URL", "SENTOS_API_KEY", "SENTOS_API_SECRET", "SENTOS_ORDER_PUSH", "SENTOS_CHANNEL_ID", "SENTOS_WAREHOUSE_ID"];
const buildKeys = ["NEXT_PUBLIC_SITE_URL", "NEXT_PUBLIC_SHIPPING_FEE", "NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD", "NEXT_PUBLIC_COD_FEE"];
const effective = {};
for (const k of [...buildKeys, ...runtimeKeys, ...adminKeys, "ORDER_COOKIE_SECRET", "HEALTH_TOKEN"]) if (get(k) !== undefined) effective[k] = get(k);
// What the settings files below carry: the same values, plus DATA_DIR=/home/<CPANEL_USER>/maxycell-data when only
// CPANEL_USER (not a secret) is given (scripts/data-dir.mjs, shared with env:check). A DATA_DIR that is set is kept as is.
// The derived folder is checked below like any other value; as before, it is not passed to `next build`.
const shipped = { ...effective };
const derivedDataDir = cpanelDataDir({ DATA_DIR: effective.DATA_DIR, CPANEL_USER: get("CPANEL_USER") });
if (derivedDataDir) shipped.DATA_DIR = derivedDataDir;

const rules = await import(new URL("../src/lib/envRules.ts", import.meta.url));
// The same rules and the same values `npm run env:check -- --prod` sees, in live mode (everything except a --test-build):
// beyond the keys that get packaged, also look at any NEXT_PUBLIC_* (a secret there would be baked into the bundle) and at the
// dev-only card switch, so the two commands can never disagree. Sandbox keys, a sandbox host on live keys and missing company
// details are errors here, so the build below is never started for a package the live site would refuse.
const checked = { ...shipped };
for (const k of new Set([...Object.keys(layered), ...Object.keys(process.env)])) if ((k.startsWith("NEXT_PUBLIC_") || k === "IYZICO_SIMULATE") && get(k) !== undefined) checked[k] = get(k);
const issues = rules.checkEnv(checked, { production: !testBuild });
if (!testBuild) {
  if (!effective.WOO_URL) issues.push({ level: "error", key: "WOO_URL", message: "Mağaza adresi yok: fiyat ve stok canlı gelmez, siparişler mağazaya düşmez. .env.production.local içine WOO_URL=https://... ekleyin." });
  if (/localhost|127\.0\.0\.1/.test(effective.NEXT_PUBLIC_SITE_URL ?? "")) issues.push({ level: "error", key: "NEXT_PUBLIC_SITE_URL", message: "Canlı pakette localhost olamaz." });
}
for (const i of issues) say(`${i.level === "error" ? "✘" : "!"} ${i.key}: ${i.message}`);
if (issues.some((i) => i.level === "error")) fail("Ayarlar düzelmeden paket üretilmez.");

// ── build
const run = (cmd, a, opts = {}) => {
  const r = spawnSync(cmd, a, { stdio: "inherit", cwd: root, ...opts });
  if (r.status !== 0) fail(`${cmd} ${a.join(" ")} başarısız oldu.`);
};
if (!skipBuild) {
  say("\n▸ next build (standalone)…");
  const buildEnv = { ...process.env, NODE_ENV: "production", BUILD_STANDALONE: "1", NEXT_TELEMETRY_DISABLED: "1" };
  for (const k of [...buildKeys, ...runtimeKeys]) if (effective[k] !== undefined) buildEnv[k] = effective[k];
  // an empty value must still win over anything in .env.local
  if (testBuild) for (const k of ["WOO_URL", "WOO_CONSUMER_KEY", "WOO_CONSUMER_SECRET", "IYZICO_API_KEY", "IYZICO_SECRET_KEY"]) buildEnv[k] = process.env[k] ?? "";
  run("npx", ["next", "build"], { env: buildEnv });
}
const standalone = join(root, ".next/standalone");
if (!existsSync(join(standalone, "server.js"))) fail(".next/standalone/server.js yok. Derleme BUILD_STANDALONE=1 ile yapılmalı (--skip-build kullandıysanız önce tam derleyin).");

// ── assemble: app.js (Passenger entry) + runtime/ (Next standalone with its own node_modules)
// The runtime lives in a sub-folder because CloudLinux's Node selector turns <app root>/node_modules into a symlink.
say("\n▸ paket hazırlanıyor…");
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "runtime"), { recursive: true });
cpSync(standalone, join(out, "runtime"), { recursive: true, verbatimSymlinks: true });
cpSync(join(root, ".next/static"), join(out, "runtime/.next/static"), { recursive: true });
if (existsSync(join(root, "public"))) cpSync(join(root, "public"), join(out, "runtime/public"), { recursive: true });
for (const stray of [".env", ".env.local", ".env.production.local", "dist", ".data", ".git"]) rmSync(join(out, "runtime", stray), { recursive: true, force: true });

cpSync(join(root, "scripts/cpanel-settings.cjs"), join(out, "settings.cjs"));
writeFileSync(
  join(out, "app.js"),
  `// Phusion Passenger startup file (cPanel > Setup Node.js App > "Application startup file": app.js).
// The site itself lives in ./runtime. Settings: cPanel environment variables, else ~/maxycell-ayarlar.env (outside the
// app folder, so an update never deletes it), else runtime/.env.production.local. See settings.cjs.
require("./settings.cjs").loadSettings(__dirname);
process.env.NODE_ENV = "production";
// The server's own hostname is often exported as HOSTNAME; Next would try to bind to it. Passenger supplies the socket.
process.env.HOSTNAME = "0.0.0.0";
require("./runtime/server.js");
`,
);

// ── sharp: the build machine may not be linux-x64 (the host is); bring the Linux binaries and a WASM fallback
function ensureLinuxSharp() {
  const nm = join(out, "runtime/node_modules");
  const pkgFile = join(nm, "sharp/package.json");
  if (!existsSync(pkgFile)) return say("  sharp pakette yok (görsel optimizasyonu ham dosyaya düşer).");
  const optional = JSON.parse(readFileSync(pkgFile, "utf8")).optionalDependencies ?? {};
  const wanted = ["@img/sharp-linux-x64", "@img/sharp-libvips-linux-x64", "@img/sharp-wasm32"].filter((n) => optional[n]);
  const missing = wanted.filter((n) => !existsSync(join(nm, n)));
  if (process.platform === "linux" && process.arch === "x64" && !missing.length) return;
  say(`  Linux sharp ikilileri ekleniyor: ${missing.join(", ")}`);
  const tmp = mkdtempSync(join(os.tmpdir(), "mxc-sharp-"));
  writeFileSync(join(tmp, "package.json"), "{}");
  run("npm", ["install", "--force", "--ignore-scripts", "--no-audit", "--no-fund", "--os=linux", "--cpu=x64", "--libc=glibc", ...wanted.map((n) => `${n}@${optional[n]}`)], { cwd: tmp });
  for (const scope of ["@img", "@emnapi"]) {
    const from = join(tmp, "node_modules", scope);
    if (existsSync(from)) for (const name of readdirSync(from)) cpSync(join(from, name), join(nm, scope, name), { recursive: true, verbatimSymlinks: true });
  }
  for (const name of existsSync(join(nm, "@img")) ? readdirSync(join(nm, "@img")) : []) if (/darwin|win32/.test(name)) rmSync(join(nm, "@img", name), { recursive: true, force: true });
  rmSync(tmp, { recursive: true, force: true });
}
ensureLinuxSharp();

// ── iyzico SDK: Next's tracer copies only part of it (it is required dynamically) and the host never runs npm install.
// Replace it with the complete production tree, then prove from the assembled folder that it loads and signs a request.
say("\n▸ iyzico SDK tam olarak ekleniyor ve denetleniyor…");
try {
  const sdk = installIyzipayTree(join(out, "runtime/node_modules"));
  say(`  iyzipay ${sdk.version} + ${sdk.dependencies} bağımlılık eklendi`);
  say(`  ${smokeIyzipay(join(out, "runtime"))}`);
} catch (e) {
  fail(`Paketteki iyzico SDK çalışmıyor; kartla ödeme anahtarlar girilince 502 verirdi. Paket üretilmedi.\n${e.message}`);
}

// ── runtime settings to paste into cPanel (kept outside the zip on purpose)
const lines = [
  "# cPanel > Setup Node.js App > uygulamanız > Environment variables bölümüne tek tek ekleyin.",
  "# Bu dosya gizli bilgi içerir: kimseyle paylaşmayın, e-postayla göndermeyin.",
  "# NEXT_PUBLIC_* değerleri pakete derleme sırasında gömüldü; buraya gerekmez.",
  "#",
  "# Veri klasörü (Privé davet kayıtları burada tutulur). Uygulama klasörünün DIŞINDA olmalı, yoksa güncellemede silinir.",
  "# Önce File Manager'da bu klasörü oluşturun, sonra satırın başındaki # işaretini kaldırıp kullanıcı adınızı yazın:",
  "# DATA_DIR=/home/KULLANICI_ADINIZ/maxycell-data",
  "",
];
for (const k of [...runtimeKeys, ...adminKeys, "ORDER_COOKIE_SECRET", "HEALTH_TOKEN"]) if (shipped[k] !== undefined) lines.push(`${k}=${shipped[k]}`);
writeFileSync(join(dist, "RUNTIME-ENV.txt"), lines.join("\n") + "\n", { mode: 0o600 });
chmodSync(join(dist, "RUNTIME-ENV.txt"), 0o600);

// The same settings as ONE file. Upload it once to the home folder (/home/<user>/maxycell-ayarlar.env, next to the
// app folder, not inside it): app.js reads it at start-up and no update ever deletes it. No need to type each
// variable into the cPanel screen. DATA_DIR (set, or derived from CPANEL_USER) points outside the app folder.
const envFile = [...runtimeKeys, ...adminKeys, "ORDER_COOKIE_SECRET", "HEALTH_TOKEN"].filter((k) => shipped[k] !== undefined).map((k) => `${k}=${shipped[k]}`);
writeFileSync(join(dist, "maxycell-ayarlar.env"), envFile.join("\n") + "\n", { mode: 0o600 });
chmodSync(join(dist, "maxycell-ayarlar.env"), 0o600);

// ── zip
const zip = join(dist, "maxycell-cpanel.zip");
rmSync(zip, { force: true });
run("zip", ["-qry", zip, "app.js", "settings.cjs", "runtime", "-x", "*.DS_Store"], { cwd: out });

const mb = (n) => (n / 1024 / 1024).toFixed(1);
const dirSize = (d) => readdirSync(d, { withFileTypes: true }).reduce((s, e) => s + (e.isDirectory() ? dirSize(join(d, e.name)) : e.isSymbolicLink() ? 0 : statSync(join(d, e.name)).size), 0);
say(`\n✔ ${zip}  (${mb(statSync(zip).size)} MB zip, ${mb(dirSize(out))} MB açılmış)`);
say(`✔ ${join(dist, "RUNTIME-ENV.txt")}  (cPanel ortam değişkenleri)`);
say(`✔ ${join(dist, "maxycell-ayarlar.env")}  (aynı ayarlar tek dosyada: bir kez /home/<kullanıcı>/ klasörüne, adını değiştirmeden yükleyin)`);
say("\nSonraki adım: docs/veridyen-kurulum.md");
