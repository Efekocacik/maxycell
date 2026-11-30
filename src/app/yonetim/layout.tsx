import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { adminEnabled } from "@/lib/adminAuth";

// Never prerendered: every request checks the settings and the session on the server.
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { default: "Yönetim", template: "%s · Yönetim" },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

/** The owner area exists only when ADMIN_USERS and ADMIN_SESSION_SECRET are set; otherwise every page is a 404. */
export default function Layout({ children }: LayoutProps<"/yonetim">) {
  if (!adminEnabled()) notFound();
  return <div className="container-x py-8 sm:py-10">{children}</div>;
}
