// Composes landscape showcase plates (1160x800, 1.45:1) for the works wheel and
// a few tight detail crops for the storytelling sections, from the processed
// product photos in public/products.
//   node scripts/build-showcase.mjs
import sharp from "sharp";
import { mkdir, readdir } from "node:fs/promises";
import path from "node:path";

const W = 1160, H = 800;
const src = path.resolve("public/products");
const out = path.resolve("public/showcase");
await mkdir(out, { recursive: true });

const accent = (slug) =>
  slug.startsWith("cr") ? ["#1567e6", "#4da3ff"] : slug.startsWith("ag") ? ["#e63b2e", "#ff8a7a"] : ["#15b86b", "#ffc83d"];

const plate = (slug) => {
  const [a, b] = accent(slug);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0f1730"/><stop offset="1" stop-color="#05080f"/>
    </linearGradient>
    <radialGradient id="g1" cx="0.28" cy="0.35" r="0.55"><stop offset="0" stop-color="${a}" stop-opacity="0.55"/><stop offset="1" stop-color="${a}" stop-opacity="0"/></radialGradient>
    <radialGradient id="g2" cx="0.78" cy="0.8" r="0.5"><stop offset="0" stop-color="${b}" stop-opacity="0.35"/><stop offset="1" stop-color="${b}" stop-opacity="0"/></radialGradient>
    <radialGradient id="floor" cx="0.5" cy="0.92" r="0.45"><stop offset="0" stop-color="#000" stop-opacity="0.55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <rect width="${W}" height="${H}" fill="url(#g1)"/>
  <rect width="${W}" height="${H}" fill="url(#g2)"/>
  <rect width="${W}" height="${H}" fill="url(#floor)"/>
  <g stroke="#ffffff" stroke-opacity="0.045">${Array.from({ length: 24 }, (_, i) => `<line x1="${i * 50}" y1="0" x2="${i * 50}" y2="${H}"/>`).join("")}${Array.from({ length: 17 }, (_, i) => `<line x1="0" y1="${i * 50}" x2="${W}" y2="${i * 50}"/>`).join("")}</g>
</svg>`);
};

const slugs = (await readdir(src, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name);
for (const slug of slugs) {
  const resized = await sharp(path.join(src, slug, "front-lg.webp"))
    .resize({ height: 640, width: 760, fit: "inside" })
    .toBuffer({ resolveWithObject: true });
  // Round the plate's corners so it reads as a physical blister card on the dark stage.
  const r = 22;
  const mask = Buffer.from(`<svg width="${resized.info.width}" height="${resized.info.height}"><rect width="100%" height="100%" rx="${r}" ry="${r}" fill="#fff"/></svg>`);
  const product = await sharp(resized.data)
    .ensureAlpha()
    .composite([{ input: mask, blend: "dest-in" }])
    .toBuffer({ resolveWithObject: true });
  // soft drop shadow: blurred dark silhouette
  const shadow = await sharp(product.data).ensureAlpha().modulate({ brightness: 0.05 }).blur(28).toBuffer();
  const left = Math.round((W - product.info.width) / 2);
  const top = Math.round((H - product.info.height) / 2) - 10;
  await sharp(plate(slug))
    .composite([
      { input: shadow, left: left + 10, top: top + 36, blend: "multiply" },
      { input: product.data, left, top },
    ])
    .webp({ quality: 82 })
    .toFile(path.join(out, `${slug}.webp`));
  console.log("plate", slug);
}

// Story crops: tight details from the large plates.
const story = path.resolve("public/story");
await mkdir(story, { recursive: true });
const crops = [
  ["cr2032", "cells", { left: 0.18, top: 0.33, width: 0.64, height: 0.42 }],
  ["ag13", "grid", { left: 0.14, top: 0.3, width: 0.72, height: 0.48 }],
  ["23a", "cylinder", { left: 0.1, top: 0.2, width: 0.8, height: 0.3 }],
  ["cr2450", "coin", { left: 0.2, top: 0.36, width: 0.6, height: 0.4 }],
];
for (const [slug, name, r] of crops) {
  const img = sharp(path.join(src, slug, "front-lg.webp"));
  const meta = await img.metadata();
  const region = {
    left: Math.round(meta.width * r.left),
    top: Math.round(meta.height * r.top),
    width: Math.round(meta.width * r.width),
    height: Math.round(meta.height * r.height),
  };
  await img.extract(region).resize({ width: 1200, withoutEnlargement: false }).webp({ quality: 82 }).toFile(path.join(story, `${name}.webp`));
  console.log("story", name);
}

// ─── Square plates for the 3D carousel (900×900) ────────────────────────
const car = path.resolve("public/carousel");
await mkdir(car, { recursive: true });
const S = 900;
const squarePlate = (slug) => {
  const [a, b] = accent(slug);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#121b36"/><stop offset="1" stop-color="#05080f"/></linearGradient>
    <radialGradient id="g1" cx="0.3" cy="0.3" r="0.6"><stop offset="0" stop-color="${a}" stop-opacity="0.5"/><stop offset="1" stop-color="${a}" stop-opacity="0"/></radialGradient>
    <radialGradient id="g2" cx="0.8" cy="0.85" r="0.5"><stop offset="0" stop-color="${b}" stop-opacity="0.3"/><stop offset="1" stop-color="${b}" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${S}" height="${S}" fill="url(#bg)"/><rect width="${S}" height="${S}" fill="url(#g1)"/><rect width="${S}" height="${S}" fill="url(#g2)"/>
</svg>`);
};
for (const slug of slugs) {
  const resized = await sharp(path.join(src, slug, "front-lg.webp")).resize({ height: 700, width: 640, fit: "inside" }).toBuffer({ resolveWithObject: true });
  const mask = Buffer.from(`<svg width="${resized.info.width}" height="${resized.info.height}"><rect width="100%" height="100%" rx="20" ry="20" fill="#fff"/></svg>`);
  const product = await sharp(resized.data).ensureAlpha().composite([{ input: mask, blend: "dest-in" }]).toBuffer({ resolveWithObject: true });
  const shadow = await sharp(product.data).ensureAlpha().modulate({ brightness: 0.05 }).blur(26).toBuffer();
  const left = Math.round((S - product.info.width) / 2);
  const top = Math.round((S - product.info.height) / 2) - 8;
  await sharp(squarePlate(slug))
    .composite([{ input: shadow, left: left + 8, top: top + 30, blend: "multiply" }, { input: product.data, left, top }])
    .webp({ quality: 82 })
    .toFile(path.join(car, `${slug}.webp`));
  console.log("carousel", slug);
}

// ─── Brand crops: full-width top band of each blister (header, model code, wordmark), 16:10 ──
const brand = path.resolve("public/brand");
await mkdir(brand, { recursive: true });
for (const slug of slugs) {
  const img = sharp(path.join(src, slug, "front-lg.webp"));
  const meta = await img.metadata();
  const cropW = meta.width;
  const cropH = Math.min(meta.height, Math.round(cropW * 0.625));
  await img
    .extract({ left: 0, top: Math.round(meta.height * 0.015), width: cropW, height: cropH })
    .resize({ width: 800, height: 500, fit: "cover", position: "centre" })
    .webp({ quality: 80 })
    .toFile(path.join(brand, `${slug}.webp`));
  console.log("brand", slug);
}
