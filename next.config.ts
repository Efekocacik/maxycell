import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";
/** Baseline security headers. CSP keeps 'unsafe-inline' for Next's hydration scripts and JSON-LD; everything else is locked to self. */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  // The browser only ever talks to this site. The shop backend is reached from the server and must not appear here.
  `connect-src 'self'${isProd ? "" : " ws: wss:"}`,
  "frame-src https://*.iyzipay.com https://*.iyzico.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://*.iyzipay.com https://*.iyzico.com",
  "manifest-src 'self'",
  "object-src 'none'",
  ...(isProd ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
  { key: "X-DNS-Prefetch-Control", value: "on" },
  // The site never needs to share a window with, or be read by, another origin.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
];

const nextConfig: NextConfig = {
  // Self-hosting (Veridyen NodeJS Hosting, VPS, Docker): `npm run package:cpanel` builds with BUILD_STANDALONE=1,
  // which emits a minimal server folder. Normal builds (dev, tests, Vercel) are unaffected.
  ...(process.env.BUILD_STANDALONE === "1" ? { output: "standalone" as const, outputFileTracingRoot: __dirname } : {}),
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      // Owner screen: never indexed, never cached by a proxy (pages are dynamic and send no-store themselves as well).
      { source: "/yonetim/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }, { key: "Cache-Control", value: "no-store, max-age=0" }] },
      { source: "/yonetim", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }, { key: "Cache-Control", value: "no-store, max-age=0" }] },
    ];
  },
  // Canonical host is www.maxycell.com.tr; send the bare domain there.
  // Deliberately NO http -> https rule here: behind LiteSpeed/Passenger we cannot prove which x-forwarded-proto the app sees
  // (a proxy that always says "http" would redirect forever and take the site down). That redirect is a host setting:
  // cPanel > Domains > Force HTTPS Redirect (docs/veridyen-kurulum.md, bölüm 6).
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "maxycell.com.tr" }],
        destination: "https://www.maxycell.com.tr/:path*",
        permanent: true,
      },
    ];
  },
  // The iyzipay SDK requires its resource modules dynamically; load it with Node at runtime.
  serverExternalPackages: ["iyzipay"],
  images: {
    formats: ["image/avif", "image/webp"],
    // All product pictures ship with the site; the image optimizer is not allowed to fetch anything from other hosts.
    remotePatterns: [],
  },
  turbopack: {
    // Pin the workspace root: a stray package-lock.json one level up otherwise confuses root detection.
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
