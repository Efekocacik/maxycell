#!/usr/bin/env node
// Makes the product pack photos brighter, more contrasty and more vivid, without touching anything that depends on them:
// every file keeps its name, its pixel size and its transparency (alpha), so the site, the intro, the hero, the footer,
// the cards, the cart and the WooCommerce sync pick the new look up on their own.
//
//   node scripts/enhance-images.mjs                       .image-originals/ → public/products/
//   node scripts/enhance-images.mjs --out /tmp/preview    write somewhere else first (to look at it)
//   node scripts/enhance-images.mjs --models cr2032,ag13  only these
//   node scripts/enhance-images.mjs --restore             put the untouched photos back
//
// It always starts from the pristine photos in .image-originals/ (git-ignored; created on the first run from the
// checked-in files), so running it twice never enhances twice. Tune the look in LOOK below.
import sharp from "sharp";
import { cpSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const value = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);

const publicDir = path.resolve("public/products");
const originals = path.resolve(value("source") ?? ".image-originals");
const outDir = path.resolve(value("out") ?? "public/products");
const only = value("models")?.split(",");

/** The look. Every number is a strength: 0 = off, 1 = the stated amount. */
const LOOK = {
  /** Fraction of pixels clipped at each end when stretching the tonal range (removes the grey veil). */
  clip: 0.004,
  /** The stretch may not brighten more than this, or pale card faces would burn out. */
  maxGain: 1.24,
  /** S-curve contrast on luminance (0 flat … 1 strong). */
  contrast: 0.62,
  /** < 1 lifts the midtones (brighter, glossier). */
  gamma: 0.9,
  /** Saturation: extra for dull colours (vibrance) and a flat multiplier. Greys and whites are left alone. */
  vibrance: 0.75,
  saturation: 1.16,
  /** Colourfulness below which a pixel counts as "white/grey paper" and is left neutral (0..1). */
  neutral: 0.07,
  /** The photos carry a cool studio cast; the pale card face is pulled back to neutral white (max change per channel). */
  whiteBalance: 0.07,
  /** Unsharp mask after resizing (sigma in px at 1200 px wide; smaller sizes scale it down). */
  sharpen: 0.9,
};

const SIZES = { lg: 1200, md: 640, sm: 320 };
const QUALITY = { lg: 88, md: 84, sm: 82 };

if (flag("restore")) {
  if (!existsSync(originals)) throw new Error(`${originals} yok: geri yüklenecek özgün görsel bulunamadı.`);
  cpSync(originals, outDir, { recursive: true });
  console.log("Özgün görseller geri yüklendi:", outDir);
  process.exit(0);
}
if (!existsSync(originals)) {
  cpSync(publicDir, originals, { recursive: true });
  console.log("Özgün görseller yedeklendi:", originals);
}

// ── tone helpers (lookup tables keep 70 images × 1.9 M pixels fast)
const LUT_N = 1024;
const smooth = (y) => y * y * (3 - 2 * y);

function buildTone(black, white) {
  const gain = Math.min(LOOK.maxGain, 255 / Math.max(1, white - black));
  const lut = new Float32Array(LUT_N + 1);
  for (let i = 0; i <= LUT_N; i++) {
    let y = i / LUT_N; // input luminance 0..1
    y = Math.min(1, Math.max(0, (y * 255 - black) * gain / 255)); // stretch
    y = y + LOOK.contrast * (smooth(y) - y); // S-curve
    y = Math.pow(y, LOOK.gamma); // lift
    lut[i] = Math.min(1, y);
  }
  return lut;
}

/** RGBA bytes in, RGBA bytes out. Alpha is never modified. */
function enhance(buf, w, h) {
  const n = w * h;
  const hist = new Uint32Array(256);
  let solid = 0;
  for (let i = 0; i < n; i++) {
    if (buf[i * 4 + 3] < 250) continue; // statistics from the opaque pack only (the cut-out edge and slot are transparent)
    const y = Math.round(0.299 * buf[i * 4] + 0.587 * buf[i * 4 + 1] + 0.114 * buf[i * 4 + 2]);
    hist[y]++;
    solid++;
  }
  let black = 0, white = 255, acc = 0;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= solid * LOOK.clip) { black = v; break; } }
  acc = 0;
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= solid * LOOK.clip) { white = v; break; } }
  black = Math.min(black, 40); // never crush real shadow detail
  const tone = buildTone(black, Math.max(white, 190));

  // White balance: the brightest low-colour pixels are the card's white face; make their average neutral.
  const sum = [0, 0, 0];
  let count = 0;
  const cutoff = Math.max(170, white - 28);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (buf[o + 3] < 250) continue;
    const r = buf[o], g = buf[o + 1], b = buf[o + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    if (y >= cutoff && Math.max(r, g, b) - Math.min(r, g, b) < 40) { sum[0] += r; sum[1] += g; sum[2] += b; count++; }
  }
  const wb = [1, 1, 1];
  if (count > n * 0.01) {
    const avg = sum.map((s) => s / count);
    const target = (avg[0] + avg[1] + avg[2]) / 3;
    for (let c = 0; c < 3; c++) wb[c] = Math.min(1 + LOOK.whiteBalance, Math.max(1 - LOOK.whiteBalance, target / avg[c]));
  }

  for (let i = 0; i < n; i++) {
    const o = i * 4;
    let r = Math.min(1, (buf[o] / 255) * wb[0]), g = Math.min(1, (buf[o + 1] / 255) * wb[1]), b = Math.min(1, (buf[o + 2] / 255) * wb[2]);
    const y0 = 0.299 * r + 0.587 * g + 0.114 * b;
    const y1 = tone[Math.round(y0 * LUT_N)];
    if (y0 > 0.002) {
      const k = y1 / y0; // scale the colour with its luminance: hue stays put
      r *= k; g *= k; b *= k;
    } else {
      r = g = b = y1;
    }
    // Gamut: a channel above 1 is pulled back toward the grey of the same brightness instead of being cut off.
    const m = Math.max(r, g, b);
    if (m > 1) {
      const t = (1 - y1) / (m - y1 || 1);
      r = y1 + (r - y1) * t; g = y1 + (g - y1) * t; b = y1 + (b - y1) * t;
    }
    // Vibrance + saturation in HSV (value and hue unchanged).
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const d = mx - mn;
    if (d > 0.02 && mx > 0.04) {
      const s = d / mx;
      // Ramp from 0 (paper white / grey) to full strength: pale areas must stay neutral, colours get the boost.
      const ramp = Math.min(1, Math.max(0, (s - LOOK.neutral) / 0.18));
      const w = ramp * ramp * (3 - 2 * ramp);
      const boosted = Math.min(1, s * (1 + LOOK.vibrance * (1 - s)) * LOOK.saturation);
      const s2 = s + (boosted - s) * w;
      const f = s2 / s; // scale the chroma about the maximum channel
      r = mx - (mx - r) * f; g = mx - (mx - g) * f; b = mx - (mx - b) * f;
    }
    buf[o] = Math.max(0, Math.min(255, Math.round(r * 255)));
    buf[o + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
    buf[o + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
  }
}

const models = readdirSync(originals, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).filter((m) => !only || only.includes(m));

let done = 0;
for (const model of models) {
  mkdirSync(path.join(outDir, model), { recursive: true });
  for (const side of ["front", "back"]) {
    for (const stem of [`${side}-cut`, side]) {
      const src = path.join(originals, model, `${stem}-lg.webp`);
      if (!existsSync(src)) continue;
      const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      enhance(data, info.width, info.height);
      const big = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
      for (const [name, px] of Object.entries(SIZES)) {
        // Same pixel size as the file being replaced, so every layout that measured it keeps working.
        const ref = await sharp(path.join(originals, model, `${stem}-${name}.webp`)).metadata();
        let img = sharp(big);
        if (name !== "lg") img = img.resize({ width: ref.width, height: ref.height, fit: "fill", kernel: "lanczos3" });
        if (LOOK.sharpen > 0) img = img.sharpen({ sigma: Math.max(0.5, (LOOK.sharpen * px) / 1200 + 0.3), m1: 0.8, m2: 1.8 });
        await img.webp({ quality: QUALITY[name], alphaQuality: 100, smartSubsample: true, effort: 5 }).toFile(path.join(outDir, model, `${stem}-${name}.webp`));
      }
      done++;
    }
  }
  console.log("ok", model);
}
console.log(`\n${done} görsel (x3 boyut) işlendi → ${outDir}`);
