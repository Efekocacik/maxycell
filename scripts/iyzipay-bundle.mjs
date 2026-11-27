#!/usr/bin/env node
// Puts the COMPLETE iyzico SDK (with postman-request and every transitive dependency) into a packaged runtime, then proves
// it works from there. Used by scripts/package-cpanel.mjs.
//
// Why: src/lib/iyzico.ts loads the SDK with a dynamic require, so Next's file tracer copies only part of it
// (lib/IyzipayResource.js, lib/utils.js, lib/requests/ and postman-request are left out), and the host never runs npm install.
//
//   node scripts/iyzipay-bundle.mjs --self-test    install + smoke in a throw-away folder (no Next build needed; used by CI)
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "..");

/** The exact SDK version package-lock.json pins, so the package carries what the unit tests and typecheck saw. */
export function lockedIyzipayVersion() {
  const lock = JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8"));
  const version = lock.packages?.["node_modules/iyzipay"]?.version;
  if (!version) throw new Error("package-lock.json içinde iyzipay sürümü bulunamadı.");
  return version;
}

/**
 * Installs iyzipay's production tree into a temp folder and copies it to <nodeModules>/iyzipay (replaced in full).
 * The dependencies go NEXT TO the SDK, in iyzipay/node_modules, so they can never overwrite or be confused with a different
 * version of the same package that Next traced for the site itself. Node resolves them from the SDK's real path first.
 */
export function installIyzipayTree(nodeModules) {
  const version = lockedIyzipayVersion();
  const tmp = mkdtempSync(join(os.tmpdir(), "mxc-iyzipay-"));
  try {
    // The repo's overrides (patched qs/uuid under postman-request) must apply here too, or the package would ship the old ones.
    const { overrides } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    writeFileSync(join(tmp, "package.json"), JSON.stringify({ name: "iyzipay-bundle", private: true, dependencies: { iyzipay: version }, ...(overrides ? { overrides } : {}) }));
    // The repo lock keeps transitive versions identical to the ones we developed against.
    cpSync(join(root, "package-lock.json"), join(tmp, "package-lock.json"));
    // iyzipay is pure JS, so installing on macOS/Windows gives the same files the Linux host needs.
    const r = spawnSync("npm", ["install", "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund", "--loglevel=error"], { cwd: tmp, encoding: "utf8" });
    if (r.status !== 0) throw new Error(`iyzipay kurulumu (npm install) başarısız oldu:\n${r.stderr || r.stdout}`);
    const installed = join(tmp, "node_modules");
    if (!existsSync(join(installed, "iyzipay/lib/IyzipayResource.js"))) throw new Error("npm install sonrası iyzipay eksik çıktı.");

    const target = join(nodeModules, "iyzipay");
    rmSync(target, { recursive: true, force: true });
    mkdirSync(nodeModules, { recursive: true });
    cpSync(join(installed, "iyzipay"), target, { recursive: true });
    const deps = join(target, "node_modules");
    for (const name of readdirSync(installed)) {
      if (name === "iyzipay" || name === ".bin" || name.startsWith(".")) continue;
      cpSync(join(installed, name), join(deps, name), { recursive: true });
    }
    return { version, dependencies: readdirSync(deps).length };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// Runs in a fresh node process whose only input is the packaged runtime folder (argv[1]).
const childSource = String.raw`
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const crypto = require("node:crypto");
const { createRequire } = require("node:module");
const runtime = fs.realpathSync(process.argv[1]);
const fail = (m) => { console.error(m); process.exit(1); };
const requireFromRuntime = createRequire(path.join(runtime, "package.json"));

// The package sits inside the repo, so a missing file would silently resolve from the repo's node_modules. On the host that
// cannot happen: make anything outside the package "not found" (optional requires inside try/catch then behave as on the host).
const Module = require("node:module");
const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  const file = resolveFilename.call(this, request, ...rest);
  if (path.isAbsolute(file) && !fs.realpathSync(file).startsWith(runtime + path.sep)) {
    const e = new Error("Cannot find module '" + request + "' (paket dışında bulundu, pakette yok)");
    e.code = "MODULE_NOT_FOUND";
    throw e;
  }
  return file;
};

// The server reaches the SDK through the hashed alias Next writes into .next/node_modules; load that way too.
const aliasDir = path.join(runtime, ".next/node_modules");
const aliases = fs.existsSync(aliasDir) ? fs.readdirSync(aliasDir).filter((n) => /^iyzipay-/.test(n)) : [];
const sdkDir = fs.realpathSync(path.join(runtime, "node_modules/iyzipay"));
for (const alias of aliases) {
  const real = fs.realpathSync(path.join(aliasDir, alias));
  if (real !== sdkDir) fail(".next/node_modules/" + alias + " bağlantısı " + real + " konumuna gidiyor; beklenen " + sdkDir);
  createRequire(path.join(runtime, ".next/server/x.js"))(alias);
}

const Iyzipay = requireFromRuntime("iyzipay");
const apiKey = "smoke-api-key", secretKey = "smoke-secret-key";
const seen = [];
const server = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    seen.push({ method: req.method, url: req.url, headers: req.headers, body });
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ status: "success", token: "smoke-token" }));
  });
});
server.listen(0, "127.0.0.1", () => {
  const client = new Iyzipay({ apiKey, secretKey, uri: "http://127.0.0.1:" + server.address().port });
  for (const [res, fn] of [["checkoutFormInitialize", "create"], ["checkoutForm", "retrieve"], ["threedsInitialize", "create"], ["threedsPayment", "create"]]) {
    if (typeof client[res]?.[fn] !== "function") fail("SDK içinde " + res + "." + fn + " yok.");
  }
  const person = { contactName: "Smoke Test", city: "Istanbul", country: "Turkey", address: "Test Mah. 1", zipCode: "34000" };
  client.checkoutFormInitialize.create({
    locale: "tr", conversationId: "smoke", price: "1.00", paidPrice: "1.00", currency: "TRY", basketId: "smoke", paymentGroup: "PRODUCT",
    callbackUrl: "https://example.invalid/cb",
    buyer: { id: "b1", name: "Smoke", surname: "Test", email: "smoke@example.invalid", identityNumber: "11111111111", registrationAddress: "Test Mah. 1", ip: "127.0.0.1", city: "Istanbul", country: "Turkey", zipCode: "34000" },
    shippingAddress: person, billingAddress: person,
    basketItems: [{ id: "p1", name: "Smoke", category1: "Test", itemType: "PHYSICAL", price: "1.00" }],
  }, (err, result) => {
    try {
      if (err) fail("İstek gönderilemedi: " + (err.message || err));
      if (result?.status !== "success") fail("Beklenmeyen yanıt: " + JSON.stringify(result));
      const hit = seen[0];
      if (!hit || hit.method !== "POST" || !/\/checkoutform\/initialize\/auth\/ecom/.test(hit.url)) fail("İstek beklenen adrese gitmedi: " + JSON.stringify(hit && [hit.method, hit.url]));
      const auth = hit.headers.authorization || "";
      if (!auth.startsWith("IYZWSv2 ")) fail("Authorization başlığı IYZWSv2 değil.");
      const parts = Object.fromEntries(Buffer.from(auth.slice(8), "base64").toString().split("&").map((p) => [p.slice(0, p.indexOf(":")), p.slice(p.indexOf(":") + 1)]));
      const expected = crypto.createHmac("sha256", secretKey).update(parts.randomKey + hit.url.split("?")[0] + hit.body).digest("hex");
      if (parts.apiKey !== apiKey || parts.signature !== expected) fail("İmza doğrulanamadı (IYZWSv2 HMAC uyuşmuyor).");
      console.log("SDK " + require(path.join(sdkDir, "package.json")).version + " yüklendi, imzalı istek gitti");
      process.exit(0);
    } catch (e) { fail(String(e && e.stack || e)); }
  });
  setTimeout(() => fail("Zaman aşımı: istek yanıtlanmadı."), 15000).unref();
});
`;

/** Loads and uses the SDK from <runtime> in a clean child process; throws a Turkish message on any problem. */
export function smokeIyzipay(runtime) {
  if (!existsSync(join(runtime, "node_modules/iyzipay/package.json"))) throw new Error("Pakette node_modules/iyzipay yok.");
  const r = spawnSync(process.execPath, ["-e", childSource, realpathSync(runtime)], {
    cwd: runtime,
    encoding: "utf8",
    timeout: 30000,
    // No NODE_PATH, no proxy: the child sees nothing but the package.
    env: { PATH: process.env.PATH ?? "", NODE_ENV: "production", NO_PROXY: "*", no_proxy: "*" },
  });
  if (r.status !== 0) {
    // keep the cause, drop the stack-trace noise
    const text = (r.stderr || r.stdout || r.error?.message || "").split("\n").filter((l) => l.trim() && !/^\s+at |^node:internal|^\s*\^+\s*$/.test(l)).slice(0, 6).join("\n");
    throw new Error(`iyzico SDK paket içinde çalışmıyor:\n${text}`);
  }
  return r.stdout.trim();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && process.argv.includes("--self-test")) {
  // Outside the repo on purpose: if the package leaned on the repo's node_modules the smoke would still pass inside it.
  const dir = mkdtempSync(join(os.tmpdir(), "mxc-pkg-"));
  try {
    mkdirSync(join(dir, "runtime/node_modules"), { recursive: true });
    writeFileSync(join(dir, "runtime/package.json"), "{}");
    const info = installIyzipayTree(join(dir, "runtime/node_modules"));
    console.log(`✔ iyzipay ${info.version} + ${info.dependencies} bağımlılık kuruldu`);
    console.log(`✔ ${smokeIyzipay(join(dir, "runtime"))}`);
  } catch (e) {
    console.error(`\n✘ ${e.message}`);
    process.exitCode = 1;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
