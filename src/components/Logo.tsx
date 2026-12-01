import Link from "next/link";

/** Wordmark inspired by the packaging: "maxy" in ink, a dotted swoosh, "Cell" in blue. */
export function Logo({ className = "", light = false, href = "/", label = "Maxycell ana sayfa" }: { className?: string; light?: boolean; href?: string; label?: string }) {
  // The header flips these through html[data-tone="dark"]; the footer passes light and keeps fixed colours.
  const ink = light ? "#ffffff" : "var(--logo-ink, #0b1324)";
  const sub = light ? "#9fb6d8" : "var(--logo-sub, #6b7484)";
  return (
    <Link href={href} aria-label={label} className={`inline-flex items-center gap-0 select-none ${className}`}>
      <svg viewBox="0 0 230 56" height="34" className="h-8 sm:h-9 w-auto" role="img" aria-hidden="true">
        <defs>
          <linearGradient id="mxc-swoosh" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#4da3ff" />
            <stop offset="1" stopColor="#1567e6" />
          </linearGradient>
        </defs>
        <text x="0" y="40" fontFamily="var(--font-geist-sans), system-ui, sans-serif" fontWeight="800" fontSize="40" letterSpacing="-1.5" style={{ fill: ink }}>
          maxy
        </text>
        {/* dotted swoosh */}
        <g fill="url(#mxc-swoosh)">
          <circle cx="112" cy="6" r="1.6" /><circle cx="118" cy="4" r="2" /><circle cx="124" cy="6" r="2.4" />
          <circle cx="110" cy="13" r="2" /><circle cx="117" cy="11" r="2.6" /><circle cx="124" cy="13" r="3" />
          <circle cx="112" cy="21" r="2.6" /><circle cx="120" cy="20" r="3.4" />
        </g>
        <path d="M149 16c-6-6-16-6-22 1-6 7-5 18 2 23 6 4 14 4 20-1" fill="none" stroke="url(#mxc-swoosh)" strokeWidth="6" strokeLinecap="round" />
        <text x="152" y="40" fontFamily="var(--font-geist-sans), system-ui, sans-serif" fontWeight="800" fontSize="40" letterSpacing="-1.5" fill="#1567e6">
          ell
        </text>
        <text x="113" y="52" fontFamily="var(--font-geist-mono), monospace" fontSize="8.5" letterSpacing="4" style={{ fill: sub }}>
          NEW YORK
        </text>
      </svg>
    </Link>
  );
}
