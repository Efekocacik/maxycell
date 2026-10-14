#!/usr/bin/env node
// Renders the link-preview card (public/og-image.png, 1200x630) from the current product photos and the Geist font,
// so it always matches the site. Run after changing the product images or the tagline:
//   node scripts/render-og.mjs
import { chromium } from "playwright";
import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const url = (p) => pathToFileURL(path.join(root, p)).href;
const font = (weight, file) => `@font-face{font-family:G;font-weight:${weight};src:url(${url(`node_modules/geist/dist/fonts/geist-sans/${file}`)}) format("woff2")}`;

const html = `<!doctype html><meta charset="utf-8"><style>
${font(500, "Geist-Medium.woff2")}${font(700, "Geist-Bold.woff2")}${font(800, "Geist-ExtraBold.woff2")}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;overflow:hidden;font-family:G,system-ui;color:#fff;
  background:radial-gradient(900px 600px at 82% 48%,#12307a 0%,rgba(18,48,122,0) 62%),linear-gradient(135deg,#071231 0%,#050d26 100%)}
.logo{position:absolute;left:75px;top:72px;font-size:42px;font-weight:800;letter-spacing:-1.5px}
.logo b{color:#4d94ff;font-weight:800}
h1{position:absolute;left:75px;top:186px;font-size:112px;line-height:.98;letter-spacing:-5px;font-weight:800}
h1 span{display:block;color:#4d94ff}
.sub{position:absolute;left:77px;top:474px;font-size:26px;color:#b4c0d8;font-weight:500}
.chips{position:absolute;left:75px;top:540px;display:flex;gap:14px}
.chips i{font-style:normal;font-size:21px;font-weight:600;padding:15px 24px;border-radius:99px;background:rgba(255,255,255,.1);color:#fff}
.chips i:first-child{background:#fff;color:#0a1230}
.pack{position:absolute;filter:drop-shadow(0 26px 34px rgba(0,0,0,.55))}
.p1{left:752px;top:46px;height:430px;transform:rotate(-8.5deg)}
.p2{left:930px;top:292px;height:306px;transform:rotate(-8deg)}
</style>
<div class="logo">maxy<b>Cell</b></div>
<h1>Küçük hücre.<span>Büyük güç.</span></h1>
<div class="sub">Lityum ve alkalin düğme piller</div>
<div class="chips"><i>Ertesi gün kargoda</i><i>Kapıda ödeme</i><i>3D Secure</i></div>
<img class="pack p1" src="${url("public/products/cr2032/front-cut-lg.webp")}">
<img class="pack p2" src="${url("public/products/ag10/front-cut-lg.webp")}">`;

const dir = mkdtempSync(path.join(os.tmpdir(), "mxc-og-"));
const file = path.join(dir, "og.html");
writeFileSync(file, html);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(file).href);
await page.evaluate(() => document.fonts.ready);
await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
await page.screenshot({ path: path.join(root, "public/og-image.png") });
await browser.close();
console.log("public/og-image.png");
