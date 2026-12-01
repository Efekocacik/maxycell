import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { adminEnabled } from "@/lib/adminAuth";

// Never prerendered: every request checks the settings and the session on the server.
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { default: "Maxycell Yönetim", template: "%s · Maxycell Yönetim" },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  // Nothing here is ever shared or previewed.
  openGraph: null,
  twitter: null,
};

/**
 * The owner area exists only when ADMIN_USERS and ADMIN_SESSION_SECRET are set; otherwise every page is a 404.
 * It sits directly under the root layout (not in the storefront's (site) group), so no store header, footer, cart or
 * intro is rendered here: the signed-in pages get the panel shell from (panel)/layout.tsx, the login page its own card.
 */
export default function Layout({ children }: LayoutProps<"/yonetim">) {
  if (!adminEnabled()) notFound();
  return <div className="admin-root">{children}</div>;
}
