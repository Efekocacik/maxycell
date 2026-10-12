# Maxycell storefront – notes for agents

- Catalog lives in `src/data/products.ts`; images in `public/products/<slug>/{front,back}-{lg,md,sm}.webp`.
- Never move component CSS out of `@layer components` in `globals.css` (utilities must override it).
- GSAP: import from `@/lib/gsap` (plugins registered there), use `useGSAP` with `scope`.
- Commerce rules (shipping, COD fee, payment methods) are only in `src/lib/shipping.ts`.
- Orders go through `POST /api/orders`; pricing is recomputed server-side.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
