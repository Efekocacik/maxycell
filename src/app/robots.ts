import type { MetadataRoute } from "next";

const base = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.maxycell.com.tr";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/siparis/", "/odeme"] }, sitemap: `${base}/sitemap.xml` };
}
