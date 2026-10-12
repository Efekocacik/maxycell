// Cuts each product photo out of its grey studio backdrop and writes transparent WebP files:
//   public/products/<slug>/{front,back}-cut-{lg,md,sm}.webp
//
// The packs are die-cut cards, so instead of colour-keying (which leaks into the pale card face) we find the card
// rectangle from the strongest edges near each border, draw a rounded rectangle there, and punch out the hang
// slot (a pale-to-backdrop hole near the top). Then shrink 1px and feather so no grey fringe survives.
//   node scripts/cutout.mjs
import sharp from "sharp";
import { readdir } from "node:fs/promises";
import path from "node:path";

const root = path.resolve("public/products");
const sizes = { lg: 1200, md: 640, sm: 320 };
const SLOT_THRESH = 24;

const slugs = (await readdir(root, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name);

/** Outermost index in [from, to) whose energy reaches 55% of the window maximum (keeps the card's own margin). */
const outerEdge = (arr, from, to, fromStart) => {
  let max = 0;
  for (let i = from; i < to; i++) max = Math.max(max, arr[i]);
  const t = max * 0.55;
  if (fromStart) {
    for (let i = from; i < to; i++) if (arr[i] >= t) return i;
  } else {
    for (let i = to - 1; i >= from; i--) if (arr[i] >= t) return i;
  }
  return fromStart ? from : to - 1;
};

/** Backs whose crop kept a wide grey strip: where to look for the real left edge (fraction of width). */
const LEFT_ZONE = { "23a/back": [0.25, 0.5], "ag12/back": [0.25, 0.5] };

async function cut(file, key) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const lum = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) lum[i] = 0.3 * data[i * 3] + 0.59 * data[i * 3 + 1] + 0.11 * data[i * 3 + 2];

  // Edge energy per column / row (4px baseline smooths JPEG noise).
  const colE = new Float32Array(W);
  const rowE = new Float32Array(H);
  for (let y = 0; y < H; y++) {
    for (let x = 4; x < W - 4; x++) {
      colE[x] += Math.abs(lum[y * W + x + 4] - lum[y * W + x - 4]);
    }
  }
  for (let x = 0; x < W; x++) {
    for (let y = 4; y < H - 4; y++) {
      rowE[y] += Math.abs(lum[(y + 4) * W + x] - lum[(y - 4) * W + x]);
    }
  }
  const zoneX = Math.round(W * 0.14);
  const zoneY = Math.round(H * 0.1);
  const lz = LEFT_ZONE[key];
  const left = lz ? outerEdge(colE, Math.round(W * lz[0]), Math.round(W * lz[1]), true) : outerEdge(colE, 4, zoneX, true);
  const right = outerEdge(colE, W - zoneX, W - 4, false);
  const top = outerEdge(rowE, 4, zoneY, true);
  const bottom = outerEdge(rowE, H - zoneY, H - 4, false);
  const cw = right - left;
  const ch = bottom - top;
  const radius = Math.round(Math.min(cw, ch) * 0.035);

  // Rounded-rectangle alpha, inset by 1px.
  const alpha = Buffer.alloc(W * H);
  const inset = 1;
  for (let y = top + inset; y < bottom - inset; y++) {
    for (let x = left + inset; x < right - inset; x++) {
      let inside = true;
      const dx = Math.min(x - left, right - x);
      const dy = Math.min(y - top, bottom - y);
      if (dx < radius && dy < radius) {
        const cx = radius - dx, cy = radius - dy;
        inside = cx * cx + cy * cy <= radius * radius;
      }
      if (inside) alpha[y * W + x] = 255;
    }
  }

  // Hang slot: backdrop-coloured pixels enclosed inside the card's top fifth.
  const bgRef = [0, 1, 2].map((c) => {
    const vals = [];
    for (let y = 0; y < H; y += 7) for (const x of [2, 3, 4, W - 3, W - 4, W - 5]) vals.push(data[(y * W + x) * 3 + c]);
    vals.sort((a, b) => a - b);
    return vals[vals.length >> 1];
  });
  const slotBottom = top + Math.round(ch * 0.22);
  const isBackdrop = (x, y) => {
    const i = (y * W + x) * 3;
    return Math.max(Math.abs(data[i] - bgRef[0]), Math.abs(data[i + 1] - bgRef[1]), Math.abs(data[i + 2] - bgRef[2])) < SLOT_THRESH;
  };
  const seen = new Uint8Array(W * H);
  for (let y0 = top + 8; y0 < slotBottom; y0 += 3) {
    for (let x0 = left + 8; x0 < right - 8; x0 += 3) {
      const si = y0 * W + x0;
      if (seen[si] || !isBackdrop(x0, y0)) continue;
      const comp = [];
      const stack = [si];
      seen[si] = 1;
      let touches = false, minX = x0, maxX = x0, minY = y0, maxY = y0;
      while (stack.length) {
        const i = stack.pop();
        comp.push(i);
        const x = i % W, y = (i / W) | 0;
        if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
        if (y >= slotBottom) touches = true;
        for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
          if (nx <= left + 3 || nx >= right - 3 || ny <= top + 3 || ny >= bottom - 3) { touches = true; continue; }
          const ni = ny * W + nx;
          if (!seen[ni] && isBackdrop(nx, ny) && ny < slotBottom + 40) { seen[ni] = 1; stack.push(ni); }
        }
      }
      const area = comp.length;
      const boxW = maxX - minX, boxH = maxY - minY;
      const plausible = !touches && area > cw * ch * 0.001 && area < cw * ch * 0.05 && boxW > boxH * 1.3;
      if (plausible) for (const i of comp) alpha[i] = 0;
    }
  }

  const mask = await sharp(alpha, { raw: { width: W, height: H, channels: 1 } }).blur(1.1).extractChannel(0).raw().toBuffer();
  const rgba = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    rgba[i * 4] = data[i * 3];
    rgba[i * 4 + 1] = data[i * 3 + 1];
    rgba[i * 4 + 2] = data[i * 3 + 2];
    rgba[i * 4 + 3] = mask[i];
  }
  const png = await sharp(rgba, { raw: { width: W, height: H, channels: 4 } })
    .extract({ left: Math.max(0, left - 2), top: Math.max(0, top - 2), width: Math.min(W - Math.max(0, left - 2), cw + 4), height: Math.min(H - Math.max(0, top - 2), ch + 4) })
    .png()
    .toBuffer();
  return { png, box: { left, top, cw, ch, W, H } };
}

for (const slug of slugs) {
  for (const side of ["front", "back"]) {
    const src = path.join(root, slug, `${side}-lg.webp`);
    try {
      const { png, box } = await cut(src, `${slug}/${side}`);
      for (const [name, px] of Object.entries(sizes)) {
        await sharp(png)
          .resize({ width: px, height: px, fit: "inside", withoutEnlargement: true })
          .webp({ quality: 86, alphaQuality: 95 })
          .toFile(path.join(root, slug, `${side}-cut-${name}.webp`));
      }
      console.log("cut", slug, side, `${box.cw}x${box.ch} of ${box.W}x${box.H}`);
    } catch (e) {
      console.warn("skip", slug, side, e.message);
    }
  }
}
