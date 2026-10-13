/**
 * Public site address. NEXT_PUBLIC_SITE_URL is the only place the domain is configured.
 * (Safe for client code: the value is public by design.)
 */
const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "") || undefined;

/** The configured value only (undefined when NEXT_PUBLIC_SITE_URL was not set at build time). */
export const CONFIGURED_SITE_URL = configured;

/** Canonical origin for metadata, sitemap and structured data. */
export const SITE_URL = configured ?? "https://www.maxycell.com.tr";

/** Origin to send customers back to after a payment (the configured domain, else whatever host called us). */
export const returnOrigin = (req: Request) => configured ?? new URL(req.url).origin;
