#!/usr/bin/env node
/**
 * Representative pack images for models whose real photos have not arrived yet.
 *
 * Draws the Maxycell blister card as a clean illustration (blue header for lithium, red for alkaline, the model code,
 * the cells and the pack count) and writes the same twelve files a photographed model has, so every layout works.
 * The card says "TEMSİLİ GÖRSEL" at the top of both faces (where no listing chip or gallery button covers it): it is
 * not a photo and must not pass for one. Listings add their own "Temsili görsel" badge, since the drawn label is
 * unreadable at card size.
 *
 * When the real Front/Back photos arrive, replace these with scripts/process-images.mjs → cutout.mjs →
 * enhance-images.mjs (docs/gorseller.md) and drop its representativeImage flag in src/data/products.ts.
 *
 *   node scripts/render-placeholder-images.mjs            # every model below
 *   node scripts/render-placeholder-images.mjs cr927 ag5  # only these
 */
import sharp from "sharp";
import { mkdirSync } from "node:fs";
import path from "node:path";

export const MODELS = {
  cr927: { code: "CR927", family: "lithium", volt: "3V", cells: ["CR927"], count: 6 },
  cr1225: { code: "CR1225", family: "lithium", volt: "3V", cells: ["CR1225"], count: 6 },
  cr2016: { code: "CR2016", family: "lithium", volt: "3V", cells: ["CR2016"], count: 6 },
  ag5: { code: "AG5", family: "alkaline", volt: "1.5V", cells: ["LR754"], count: 12 },
  ag4: { code: "AG4", family: "alkaline", volt: "1.5V", cells: ["LR626"], count: 12 },
  ag3: { code: "AG3", family: "alkaline", volt: "1.5V", cells: ["LR41"], count: 12 },
  ag1: { code: "AG1", family: "alkaline", volt: "1.5V", cells: ["LR621"], count: 12 },
  // the store's own description: 6 pieces, 2 + 2 + 2
  "karisik-cr2032-cr2025-cr2016": { code: "CR2032 · CR2025 · CR2016", family: "lithium", volt: "3V", cells: ["CR2032", "CR2025", "CR2016"], count: 6, split: "2 + 2 + 2", mixed: true },
  // contents/count not known yet (not on the store): the card names the models only, one of each drawn, no count.
  // 27A is an 8 × 28 mm cylinder, CR2430 a 24.5 × 3 mm coin: drawn to scale against each other.
  "karisik-27a-cr2430": { code: "27A · CR2430", family: "mixed", volt: "12V · 3V", cells: ["27A", "CR2430"], cylinders: ["27A"], count: 2, mixed: true, countUnknown: true },
};

const W = 810;
const H = 1085;
const FONT = "Helvetica Neue, Helvetica, Arial, sans-serif";
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

function header(m) {
  const color = m.family === "lithium" ? "#123f8a" : m.family === "alkaline" ? "#c8102e" : "#2b2b2b";
  const label = m.family === "lithium" ? "LITHIUM" : m.family === "alkaline" ? "ALKALINE" : "SET";
  // a mixed set's model list is too long for the header corner: it goes under the logo (see subtitle)
  const code = m.mixed ? "SET" : m.code;
  return `
    <path d="M28 0 H${W - 28} Q${W} 0 ${W} 28 V214 H0 V28 Q0 0 28 0 Z" fill="${color}"/>
    <text x="44" y="190" font-family="${FONT}" font-size="26" font-weight="700" fill="#fff" fill-opacity="0.9" letter-spacing="3">TEMSİLİ GÖRSEL</text>
    <text x="44" y="96" font-family="${FONT}" font-size="54" fill="#fff" letter-spacing="2">${label}</text>
    <text x="${W - 44}" y="96" text-anchor="end" font-family="${FONT}" font-size="74" font-weight="500" fill="#fff">${esc(code)}</text>
    <text x="${W - 44}" y="168" text-anchor="end" font-family="${FONT}" font-size="46" fill="#fff">${esc(m.volt)}</text>
    <rect x="${W / 2 - 120}" y="96" width="240" height="56" rx="28" fill="#fff"/>`;
}

function subtitle(m) {
  return m.mixed ? `<text x="${W / 2}" y="372" text-anchor="middle" font-family="${FONT}" font-size="38" font-weight="700" fill="#123f8a">${esc(m.code)}</text>` : "";
}

function brand(y) {
  return `<text x="${W / 2}" y="${y}" text-anchor="middle" font-family="${FONT}" font-size="62" font-weight="800" fill="#1c1c1c" letter-spacing="-1">maxy<tspan fill="#1e6fd9">Cell</tspan></text>
    <text x="${W / 2 + 20}" y="${y + 24}" text-anchor="middle" font-family="${FONT}" font-size="16" fill="#8a8a8a" letter-spacing="6">new york</text>`;
}

/** A cylindrical cell (27A): a rounded rod with a terminal cap, standing upright. */
function cylinder(cx, cy, w, h, label) {
  return `
      <rect x="${cx - w / 2 - 14}" y="${cy - h / 2 - 14}" width="${w + 28}" height="${h + 28}" rx="${w / 2 + 14}" fill="#ffffff" fill-opacity="0.55" stroke="#c9d6e6" stroke-width="3"/>
      <rect x="${cx - w / 2}" y="${cy - h / 2}" width="${w}" height="${h}" rx="${w * 0.18}" fill="url(#rod)"/>
      <rect x="${cx - w * 0.2}" y="${cy - h / 2 - 8}" width="${w * 0.4}" height="10" rx="3" fill="#8d857b"/>
      <text x="${cx}" y="${cy}" text-anchor="middle" font-family="${FONT}" font-size="${Math.round(w * 0.42)}" font-weight="700" fill="#2a2a2a" fill-opacity="0.8" transform="rotate(-90 ${cx} ${cy})">${esc(label)}</text>`;
}

/** Cell positions on a 2- or 3-column grid inside the card body. */
function cells(m) {
  const n = m.count;
  const cols = n === 12 ? 3 : 2;
  const rows = Math.ceil(n / cols);
  const top = m.mixed ? 400 : 360;
  const bottom = 940;
  const rowH = (bottom - top) / rows;
  const colW = (W - 160) / cols;
  const r = Math.min(rowH, colW) * (n === 12 ? 0.36 : 0.4);
  // Scale for drawings that mix a cylinder with coins: the coin's radius stands for its real radius in mm.
  const coin = m.cylinders ? m.cells.find((c) => !m.cylinders.includes(c)) : undefined;
  const mmToPx = coin === "CR2430" ? r / 12.25 : 1;
  let out = "";
  for (let i = 0; i < n; i++) {
    const cx = 80 + colW * (i % cols) + colW / 2;
    const cy = top + rowH * Math.floor(i / cols) + rowH / 2;
    const label = m.cells[i % m.cells.length];
    if (m.cylinders?.includes(label)) {
      out += cylinder(cx, cy, 8 * mmToPx, 28.2 * mmToPx, label);
      continue;
    }
    out += `
      <circle cx="${cx}" cy="${cy}" r="${r + 16}" fill="#ffffff" fill-opacity="0.55" stroke="#c9d6e6" stroke-width="3"/>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#metal)"/>
      <circle cx="${cx}" cy="${cy}" r="${r * 0.86}" fill="none" stroke="#3b3b3b" stroke-opacity="0.35" stroke-width="2"/>
      <text x="${cx}" y="${cy + r * 0.12}" text-anchor="middle" font-family="${FONT}" font-size="${Math.round(r * (label.length > 5 ? 0.3 : 0.36))}" font-weight="700" fill="#2a2a2a" fill-opacity="0.75">${esc(label)}</text>`;
  }
  return out;
}

function skyline() {
  // soft city silhouette like the printed card, kept faint so it never competes with the cells
  const b = [[90, 120], [140, 210], [190, 150], [230, 260], [280, 170], [330, 230], [380, 140], [430, 300], [480, 190], [530, 240], [580, 160], [630, 220], [680, 130], [720, 180]];
  return `<g fill="#9cc1e6" fill-opacity="0.35">${b.map(([x, h]) => `<rect x="${x}" y="${640 - h}" width="40" height="${h}"/>`).join("")}</g>
    <rect x="40" y="640" width="${W - 80}" height="70" fill="#cfe2f5" fill-opacity="0.35"/>`;
}

function front(m) {
  const count = m.countUnknown ? "SET" : m.mixed ? `${m.count}'lı SET` : `${m.count}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <radialGradient id="metal" cx="38%" cy="32%" r="75%">
      <stop offset="0" stop-color="#f4f1ec"/><stop offset="0.45" stop-color="#b9b2a8"/><stop offset="1" stop-color="#6e655c"/>
    </radialGradient>
    <linearGradient id="rod" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#6e655c"/><stop offset="0.35" stop-color="#f4f1ec"/><stop offset="1" stop-color="#7a7168"/>
    </linearGradient>
    <linearGradient id="card" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#eef3f8"/></linearGradient>
  </defs>
  <rect x="0" y="0" width="${W}" height="${H}" rx="28" fill="url(#card)" stroke="#d5dde6" stroke-width="3"/>
  ${header(m)}
  ${brand(300)}
  ${subtitle(m)}
  ${skyline()}
  ${cells(m)}
  <text x="${W - 44}" y="${H - 92}" text-anchor="end" font-family="${FONT}" font-size="${m.mixed ? 40 : 66}" font-weight="800" fill="#e0242b">${esc(count)}</text>
  <text x="${W - 44}" y="${H - 44}" text-anchor="end" font-family="${FONT}" font-size="${m.mixed ? 30 : 44}" font-weight="800" fill="#e0242b">${m.mixed ? "KARIŞIK" : "PACK"}</text>
</svg>`;
}

function kind(m) {
  if (m.family === "mixed") return "Alkalin ve lityum pil seti"; // 27A is a cylinder, not a button cell
  const chem = m.family === "lithium" ? "Lityum" : "Alkalin";
  return m.mixed ? `${chem} düğme pil seti` : `${chem} düğme pil`;
}

function back(m) {
  const lines = [
    `Maxycell ${m.code}`,
    `${kind(m)} · ${m.volt}`,
    m.mixed ? `İçerik: ${m.cells.join(" + ")}` : `Eşdeğer: ${m.cells.join(", ")}`,
    m.countUnknown ? "" : `${m.count} adet${m.split ? ` (${m.split})` : ""}`,
  ].filter(Boolean);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect x="0" y="0" width="${W}" height="${H}" rx="28" fill="#f7f8fa" stroke="#d5dde6" stroke-width="3"/>
  <text x="${W / 2}" y="70" text-anchor="middle" font-family="${FONT}" font-size="26" font-weight="700" fill="#6b7785" letter-spacing="3">TEMSİLİ GÖRSEL</text>
  ${brand(170)}
  ${lines.map((l, i) => `<text x="${W / 2}" y="${330 + i * 70}" text-anchor="middle" font-family="${FONT}" font-size="${i === 0 ? 48 : 36}" font-weight="${i === 0 ? 700 : 400}" fill="#26313d">${esc(l)}</text>`).join("")}
  <rect x="120" y="680" width="${W - 240}" height="2" fill="#d5dde6"/>
  <text x="${W / 2}" y="760" text-anchor="middle" font-family="${FONT}" font-size="28" fill="#5b6672">Çocukların ulaşamayacağı yerde saklayın.</text>
  <text x="${W / 2}" y="806" text-anchor="middle" font-family="${FONT}" font-size="28" fill="#5b6672">Yutulursa hemen doktora başvurun.</text>
</svg>`;
}

const SIZES = { lg: 1200, md: 640, sm: 320 };

async function write(slug, side, svg) {
  const dir = path.resolve("public/products", slug);
  mkdirSync(dir, { recursive: true });
  const cut = await sharp(Buffer.from(svg), { density: 144 }).resize(W, H).png().toBuffer();
  // the photographed sets ship cut-outs ~810 px wide at lg and plain photos ~900x1200 on white
  for (const s of Object.keys(SIZES)) {
    const cw = s === "lg" ? W : Math.round((W * SIZES[s]) / 1200);
    const ch = Math.round((cw * H) / W);
    await sharp(cut).resize(cw, ch).webp({ quality: 90, alphaQuality: 100 }).toFile(path.join(dir, `${side}-cut-${s}.webp`));
    const ph = SIZES[s];
    const pw = Math.round((ph * 900) / 1200);
    const inner = await sharp(cut).resize({ width: Math.round(pw * 0.9), height: Math.round(ph * 0.9), fit: "inside" }).toBuffer();
    await sharp({ create: { width: pw, height: ph, channels: 3, background: "#ffffff" } })
      .composite([{ input: inner, gravity: "center" }])
      .webp({ quality: 88 })
      .toFile(path.join(dir, `${side}-${s}.webp`));
  }
}

const only = process.argv.slice(2);
for (const [slug, m] of Object.entries(MODELS)) {
  if (only.length && !only.includes(slug)) continue;
  await write(slug, "front", front(m));
  await write(slug, "back", back(m));
  console.log(`✔ public/products/${slug}/ (12 files, representative)`);
}
