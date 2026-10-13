"use client";

// Halftone wordmark: an enormous word printed as a field of dots on a 2D canvas. Each dot is sized by how much
// of a letter covers its cell, so the type keeps its edges at any scale. The pointer parts the dots on springs
// (they warm in colour as they leave their place) and a click sends a shock ring through the word.
//
// Adapted from the Hyperiux Vault "Halftone Wordmark Footer" for this site:
//  - only the canvas lives here; the footer's links stay real <Link>s in Footer.tsx
//  - the face is resolved from the page's Geist font variable (a canvas cannot read CSS variables)
//  - the print-grain pattern is built once instead of every frame
//  - the parent decides the size (this fills it) and mounts it lazily, only when the footer is near the screen
// Reduced motion: the word is drawn once, no pointer or click response.

import * as React from "react";

export interface HalftonePalette {
  /** Canvas background. */
  background: string;
  /** Dots at rest. */
  ink: string;
  /** The colour a dot warms toward as it is pushed off its place. */
  warm: string;
}

export interface HalftoneWordmarkProps {
  wordmark?: string;
  palette: HalftonePalette;
  /** Distance between dot centres in CSS px. */
  dotGap?: number;
  /** How far the pointer pushes, in CSS px. */
  radius?: number;
  /** Share of the word's total height (ascender to descender) cut off by the bottom edge, 0 to 0.6. */
  crop?: number;
  /** Print grain, 0 to 1. */
  grain?: number;
  interactive?: boolean;
  fontWeight?: number;
  /** Canvas font family; defaults to the page's Geist font. */
  fontFamily?: string;
  className?: string;
}

const SANS_FALLBACK = '"Inter", "Helvetica Neue", Arial, system-ui, sans-serif';

// #region halftone helpers (pure; unit tested)

/** Hex to [r, g, b] in 0 to 255, or null for anything that isn't #rgb / #rrggbb. */
export function hwfHex(hex: string) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((hex || "").trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** Dot radius for a cell coverage in [0, 1]: area-true, so tone stays even. */
export function hwfRadius(coverage: number, gap: number) {
  const c = coverage < 0 ? 0 : coverage > 1 ? 1 : coverage;
  return Math.sqrt(c) * gap * 0.56;
}

/**
 * One step of a dot's spring back to home, plus the push from a pointer at (px, py) within radius r.
 * Returns [x, y, vx, vy]. Away from the pointer a displaced dot always heads home and comes to rest.
 */
export function hwfStep(x: number, y: number, vx: number, vy: number, hx: number, hy: number, px: number, py: number, r: number) {
  const dx = x - px;
  const dy = y - py;
  const d2 = dx * dx + dy * dy;
  if (r > 0 && d2 < r * r) {
    const d = Math.sqrt(d2) + 0.001;
    const f = (1 - d / r) * 2.6;
    vx += (dx / d) * f;
    vy += (dy / d) * f;
  }
  vx = (vx + (hx - x) * 0.05) * 0.84;
  vy = (vy + (hy - y) * 0.05) * 0.84;
  return [x + vx, y + vy, vx, vy];
}

/** How warm a dot is drawn: 0 at home, 1 once it is `span` px or more away. */
export function hwfWarmth(x: number, y: number, hx: number, hy: number, span: number) {
  const d = Math.hypot(x - hx, y - hy);
  return span > 0 ? Math.min(1, d / span) : 0;
}

/** Font size that sets `measured` (width at 100px) to fill `width` exactly. */
export function hwfFitSize(measured: number, width: number) {
  return measured > 0 ? (width / measured) * 100 : 0;
}
// #endregion

export default function HalftoneWordmark({
  wordmark = "maxycell",
  palette,
  dotGap = 6,
  radius = 80,
  crop = 0.2,
  grain = 0.5,
  interactive = true,
  fontWeight = 800,
  fontFamily,
  className = "",
}: HalftoneWordmarkProps) {
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const opts = React.useRef({ palette, dotGap, radius, crop, grain, interactive, fontWeight, fontFamily, wordmark });
  React.useEffect(() => {
    opts.current = { palette, dotGap, radius, crop, grain, interactive, fontWeight, fontFamily, wordmark };
  });
  const key = [wordmark, dotGap, crop, grain, fontWeight, fontFamily, palette.background, palette.ink, palette.warm].join("|");

  React.useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let px = -1e5;
    let py = -1e5;
    let raf = 0;
    let visible = true;
    let awake = true;
    let alive = true;
    const ring = { x: 0, y: 0, t: -1 };
    // Flat arrays: x, y, vx, vy, hx, hy, r per dot.
    let dots = new Float32Array(0);
    let count = 0;
    let grainPattern: CanvasPattern | null = null;
    const ink = hwfHex(opts.current.palette.ink) || [233, 228, 218];
    const warm = hwfHex(opts.current.palette.warm) || [233, 118, 43];

    const family = () => {
      if (opts.current.fontFamily) return opts.current.fontFamily;
      const v = getComputedStyle(document.documentElement).getPropertyValue("--font-geist-sans").trim();
      return v || SANS_FALLBACK;
    };

    const layout = () => {
      const o = opts.current;
      const rect = root.getBoundingClientRect();
      w = Math.max(1, Math.round(rect.width));
      h = Math.max(1, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);

      // Set the word once, at a size that fills the width, on a 1x mask.
      const mask = document.createElement("canvas");
      mask.width = w;
      mask.height = h;
      const m = mask.getContext("2d", { willReadFrequently: true });
      if (!m) return;
      const fam = family();
      m.font = `${o.fontWeight} 100px ${fam}`;
      const word = o.wordmark || " ";
      const fit = hwfFitSize(m.measureText(word).width, w * 0.97);
      m.font = `${o.fontWeight} ${fit}px ${fam}`;
      const box = m.measureText(word);
      const asc = box.actualBoundingBoxAscent || fit * 0.72;
      const desc = box.actualBoundingBoxDescent || fit * 0.2;
      const c = Math.max(0, Math.min(0.6, o.crop));
      // Baseline: the word sits on the bottom edge including its descender, then drops by the cropped share.
      // Below roughly 0.25 the letters stay whole and only the tail of a "y" or "g" is cut.
      m.fillStyle = "#000";
      m.textBaseline = "alphabetic";
      m.fillText(word, (w - box.width) / 2, h + (asc + desc) * c - desc);
      const img = m.getImageData(0, 0, w, h).data;

      const gap = Math.max(3, o.dotGap);
      const cols = Math.ceil(w / gap);
      const rows = Math.ceil(h / gap);
      const tmp: number[] = [];
      for (let gy = 0; gy < rows; gy++) {
        for (let gx = 0; gx < cols; gx++) {
          // Coverage: average alpha over a 3x3 sample of the cell.
          let sum = 0;
          for (let sy = 0; sy < 3; sy++) {
            for (let sx = 0; sx < 3; sx++) {
              const x = Math.min(w - 1, Math.floor(gx * gap + ((sx + 0.5) * gap) / 3));
              const y = Math.min(h - 1, Math.floor(gy * gap + ((sy + 0.5) * gap) / 3));
              sum += img[(y * w + x) * 4 + 3];
            }
          }
          const cov = sum / (9 * 255);
          if (cov < 0.06) continue;
          const hx = gx * gap + gap / 2;
          const hy = gy * gap + gap / 2;
          tmp.push(hx, hy, 0, 0, hx, hy, hwfRadius(cov, gap));
        }
      }
      dots = new Float32Array(tmp);
      count = tmp.length / 7;

      // A fixed tile of print grain, built once per layout.
      const tile = document.createElement("canvas");
      tile.width = 256;
      tile.height = 256;
      const g = tile.getContext("2d");
      grainPattern = null;
      if (g) {
        const id = g.createImageData(256, 256);
        for (let i = 0; i < id.data.length; i += 4) {
          const v = Math.random() * 255;
          id.data[i] = id.data[i + 1] = id.data[i + 2] = v;
          id.data[i + 3] = Math.random() < 0.5 ? 0 : 255;
        }
        g.putImageData(id, 0, 0);
        grainPattern = ctx.createPattern(tile, "repeat");
      }
      awake = true;
    };

    const draw = (now: number) => {
      const o = opts.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = o.palette.background;
      ctx.fillRect(0, 0, w, h);

      const r = o.interactive && !reduced ? Math.max(0, o.radius) : 0;
      const ringAge = ring.t < 0 ? 1e9 : now - ring.t;
      const ringR = ringAge * 0.9;
      let moving = false;
      for (let i = 0; i < count; i++) {
        const j = i * 7;
        let x = dots[j];
        let y = dots[j + 1];
        let vx = dots[j + 2];
        let vy = dots[j + 3];
        const hx = dots[j + 4];
        const hy = dots[j + 5];
        if (!reduced) {
          if (ringAge < 900) {
            const dx = hx - ring.x;
            const dy = hy - ring.y;
            const d = Math.sqrt(dx * dx + dy * dy) + 0.001;
            const band = 1 - Math.min(1, Math.abs(d - ringR) / 26);
            if (band > 0) {
              const f = band * 3.2 * (1 - ringAge / 900);
              vx += (dx / d) * f;
              vy += (dy / d) * f;
            }
          }
          const s = hwfStep(x, y, vx, vy, hx, hy, px, py, r);
          x = s[0];
          y = s[1];
          vx = s[2];
          vy = s[3];
          if (Math.abs(vx) + Math.abs(vy) > 0.02 || Math.abs(x - hx) + Math.abs(y - hy) > 0.05) moving = true;
          else {
            x = hx;
            y = hy;
            vx = 0;
            vy = 0;
          }
          dots[j] = x;
          dots[j + 1] = y;
          dots[j + 2] = vx;
          dots[j + 3] = vy;
        }
        const k = hwfWarmth(x, y, hx, hy, 28);
        ctx.fillStyle =
          k > 0.02
            ? `rgb(${Math.round(ink[0] + (warm[0] - ink[0]) * k)},${Math.round(ink[1] + (warm[1] - ink[1]) * k)},${Math.round(ink[2] + (warm[2] - ink[2]) * k)})`
            : o.palette.ink;
        ctx.beginPath();
        ctx.arc(x, y, dots[j + 6], 0, 6.2832);
        ctx.fill();
      }

      if (grainPattern && o.grain > 0) {
        ctx.globalAlpha = Math.min(1, o.grain) * 0.09;
        ctx.globalCompositeOperation = "overlay";
        ctx.fillStyle = grainPattern;
        ctx.fillRect(0, 0, w, h);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      }
      // Sleep once everything is home and nothing is pushing.
      awake = moving || ringAge < 900 || px > -1e4;
    };

    const loop = (now: number) => {
      raf = 0;
      if (!visible || !alive) return;
      draw(now);
      if (awake) raf = requestAnimationFrame(loop);
    };
    const wake = () => {
      awake = true;
      if (!raf && visible && alive) raf = requestAnimationFrame(loop);
    };

    const local = (e: PointerEvent) => {
      const b = canvas.getBoundingClientRect();
      return [e.clientX - b.left, e.clientY - b.top];
    };
    const onMove = (e: PointerEvent) => {
      if (!opts.current.interactive) return;
      const p = local(e);
      px = p[0];
      py = p[1];
      wake();
    };
    const onLeave = () => {
      px = -1e5;
      py = -1e5;
      wake();
    };
    const onDown = (e: PointerEvent) => {
      if (!opts.current.interactive || reduced) return;
      const p = local(e);
      ring.x = p[0];
      ring.y = p[1];
      ring.t = performance.now();
      wake();
    };

    const start = () => {
      if (!alive) return;
      layout();
      draw(performance.now());
      wake();
    };
    // Wait for the real face so the word is set once, correctly.
    const face = `${opts.current.fontWeight} 100px ${family()}`;
    if (document.fonts?.load) document.fonts.load(face).then(start, start);
    else start();

    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerleave", onLeave);
    root.addEventListener("pointerdown", onDown);
    const ro = new ResizeObserver(() => {
      if (count === 0 && w === 0) return;
      layout();
      draw(performance.now()); // resizing the canvas clears it: repaint now so it is never left blank off-screen
      wake();
    });
    ro.observe(root);
    const io = new IntersectionObserver((entries) => {
      visible = entries[0] ? entries[0].isIntersecting : true;
      if (visible) wake();
    });
    io.observe(root);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerleave", onLeave);
      root.removeEventListener("pointerdown", onDown);
    };
  }, [key]);

  return (
    <div ref={rootRef} className={`absolute inset-0 ${className}`} data-testid="halftone">
      <canvas ref={canvasRef} aria-hidden="true" className="block h-full w-full" style={{ maxWidth: "none" }} />
    </div>
  );
}
