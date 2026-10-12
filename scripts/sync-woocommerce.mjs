#!/usr/bin/env node
/**
 * Pushes the local catalog (categories + products + images) into WooCommerce.
 * Idempotent: matches categories by slug and products by SKU, creating or updating.
 *
 *   WOO_URL=https://www.maxycell.com.tr WOO_CONSUMER_KEY=ck_x WOO_CONSUMER_SECRET=cs_x \
 *   NEXT_PUBLIC_SITE_URL=https://www.maxycell.com.tr node scripts/sync-woocommerce.mjs
 *
 * Images are referenced by URL from NEXT_PUBLIC_SITE_URL/products/<slug>/front-lg.webp,
 * so deploy the storefront (or upload the public/products folder) before syncing.
 * Pass --dry-run to print the payloads without writing.
 */
import { readFile } from "node:fs/promises";

const base = process.env.WOO_URL?.replace(/\/$/, "");
const key = process.env.WOO_CONSUMER_KEY;
const secret = process.env.WOO_CONSUMER_SECRET;
const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.maxycell.com.tr").replace(/\/$/, "");
const dry = process.argv.includes("--dry-run");
if (!base || !key || !secret) {
  console.error("WOO_URL, WOO_CONSUMER_KEY and WOO_CONSUMER_SECRET are required");
  process.exit(1);
}

// Load the TypeScript catalog through a tiny esbuild-free transpile: strip types via tsc's transpileModule.
import ts from "typescript";
const load = async (file) => {
  const src = await readFile(new URL(`../src/data/${file}.ts`, import.meta.url), "utf8");
  const js = ts.transpileModule(src.replace(/from "@\/lib\/types";?/g, ""), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const url = `data:text/javascript;base64,${Buffer.from(js).toString("base64")}`;
  return import(url);
};
const { categories } = await load("categories");
const { products } = await load("products");

const auth = "Basic " + Buffer.from(`${key}:${secret}`).toString("base64");
async function api(method, path, body) {
  if (dry && method !== "GET") { console.log(method, path, JSON.stringify(body, null, 1)); return { id: 0 }; }
  const res = await fetch(`${base}/wp-json/wc/v3${path}`, {
    method,
    headers: { Authorization: auth, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

// 1. Categories
const catIds = {};
const existingCats = await api("GET", "/products/categories?per_page=100");
for (const c of categories) {
  const found = existingCats.find((x) => x.slug === c.slug);
  const payload = { name: c.name, slug: c.slug, description: c.description };
  const saved = found ? await api("PUT", `/products/categories/${found.id}`, payload) : await api("POST", "/products/categories", payload);
  catIds[c.slug] = saved.id;
  console.log(found ? "updated" : "created", "category", c.slug, "→", saved.id);
}

// 2. Products
for (const p of products) {
  const existing = await api("GET", `/products?sku=${encodeURIComponent(p.sku)}`);
  const payload = {
    name: p.name,
    slug: p.slug,
    type: "simple",
    sku: p.sku,
    regular_price: p.price.toFixed(2),
    description: `<p>${p.description}</p><ul>${p.highlights.map((h) => `<li>${h}</li>`).join("")}</ul>`,
    short_description: `${p.chemistry} ${p.voltage} · ${p.packSize}'li paket${p.equivalents.length ? ` · Eşdeğer: ${p.equivalents.join(", ")}` : ""}`,
    categories: [{ id: catIds[p.category] }],
    images: [
      { src: `${site}${p.images.front}`, alt: `${p.name} ön yüz` },
      { src: `${site}${p.images.back}`, alt: `${p.name} arka yüz` },
    ],
    manage_stock: false,
    stock_status: p.inStock ? "instock" : "outofstock",
    attributes: [
      { name: "Kimya", visible: true, options: [p.chemistry] },
      { name: "Voltaj", visible: true, options: [p.voltage] },
      { name: "Paket", visible: true, options: [`${p.packSize} adet`] },
      { name: "Kapasite", visible: true, options: [`${p.spec.capacityMah} mAh`] },
      { name: "Ölçü", visible: true, options: [`${p.spec.diameterMm} × ${p.spec.heightMm} mm`] },
      ...(p.equivalents.length ? [{ name: "Eşdeğer kodlar", visible: true, options: p.equivalents }] : []),
    ],
    meta_data: [{ key: "_maxycell_model", value: p.model }],
  };
  const saved = existing[0] ? await api("PUT", `/products/${existing[0].id}`, payload) : await api("POST", "/products", payload);
  console.log(existing[0] ? "updated" : "created", "product", p.sku, "→", saved.id);
}

console.log("\nDone. Enable 'Kapıda Ödeme' (cod) and 'Banka Havalesi' (bacs) under WooCommerce › Ayarlar › Ödemeler.");
