// Usage: node scripts/process-images.mjs <source-dir>
// Reads <source-dir>/<MODEL>/{Front,Back}.jpg, crops away the studio background,
// and writes optimized WebP variants into public/products/<model-slug>/.
import sharp from "sharp";
import { readdir, mkdir } from "node:fs/promises";
import path from "node:path";

const src = process.argv[2];
if (!src) throw new Error("source dir required");
const out = path.resolve("public/products");
const sizes = { lg: 1200, md: 640, sm: 320 };

/** Find the bounding box of the packaging using edge density: the card has crisp
 *  edges and print, the studio backdrop only has smooth gradients. */
async function findSubject(buffer) {
  const probe = 512;
  const { data, info } = await sharp(buffer)
    .resize({ width: probe, height: probe, fit: "inside" })
    .greyscale()
    .blur(0.6)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const g = (x, y) => data[y * width + x];
  const edge = (x, y) =>
    Math.abs(g(x + 1, y) - g(x - 1, y)) + Math.abs(g(x, y + 1) - g(x, y - 1)) > 18;
  const rows = new Array(height).fill(0);
  const cols = new Array(width).fill(0);
  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      if (edge(x, y)) { rows[y]++; cols[x]++; }
    }
  }
  const span = (arr, total, minFrac) => {
    const dense = arr.map((v) => v / total >= minFrac);
    let first = dense.indexOf(true), last = dense.lastIndexOf(true);
    if (first < 0) return [0, arr.length];
    return [first, last + 1];
  };
  const [y0, y1] = span(rows, width, 0.04);
  let [x0, x1] = span(cols, height, 0.04);
  // Every pack is portrait; a near-square result means a backdrop crease leaked in.
  if ((x1 - x0) / (y1 - y0) > 0.9) [x0, x1] = span(cols, height, 0.09);
  return { minX: x0 / width, minY: y0 / height, maxX: x1 / width, maxY: y1 / height };
}

const manualCrop = {
  "cr1220/Front": { keepLeft: 0.64 },
  "cr2025/Front": { keepRight: 0.68 },
};

const models = (await readdir(src, { withFileTypes: true }))
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

for (const model of models) {
  const slug = model.toLowerCase();
  const dir = path.join(out, slug);
  await mkdir(dir, { recursive: true });
  for (const side of ["Front", "Back"]) {
    const file = path.join(src, model, `${side}.jpg`);
    const original = await sharp(file).rotate().toBuffer({ resolveWithObject: true });
    const box = await findSubject(original.data);
    // Two landscape shots include a creased backdrop that reads as "edges"; clamp them by hand.
    const fix = manualCrop[`${slug}/${side}`];
    if (fix) {
      const w = box.maxX - box.minX;
      if (fix.keepLeft) box.maxX = box.minX + w * fix.keepLeft;
      if (fix.keepRight) box.minX = box.maxX - w * fix.keepRight;
    }
    const W = original.info.width, H = original.info.height;
    const pad = 0.025;
    const left = Math.max(0, Math.floor((box.minX - pad) * W));
    const top = Math.max(0, Math.floor((box.minY - pad) * H));
    const right = Math.min(W, Math.ceil((box.maxX + pad) * W));
    const bottom = Math.min(H, Math.ceil((box.maxY + pad) * H));
    const cropped = await sharp(original.data)
      .extract({ left, top, width: right - left, height: bottom - top })
      .toBuffer();
    for (const [name, px] of Object.entries(sizes)) {
      await sharp(cropped)
        .resize({ width: px, height: px, fit: "inside", withoutEnlargement: true })
        .webp({ quality: name === "lg" ? 82 : 78 })
        .toFile(path.join(dir, `${side.toLowerCase()}-${name}.webp`));
    }
    console.log("ok", slug, side, `${right - left}x${bottom - top}`);
  }
}
