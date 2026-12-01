"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, ReceiptText, Tags } from "lucide-react";

const ITEMS = [
  { href: "/yonetim", label: "Özet", Icon: LayoutDashboard, match: (p: string) => p === "/yonetim" },
  { href: "/yonetim/siparisler", label: "Siparişler", Icon: ReceiptText, match: (p: string) => p.startsWith("/yonetim/siparis") },
  { href: "/yonetim/fiyat", label: "Fiyat kontrol", Icon: Tags, match: (p: string) => p.startsWith("/yonetim/fiyat") },
] as const;

/** The panel's three sections. "side": the desktop sidebar; "bar": the phone's bottom bar. */
export function AdminNavLinks({ variant }: { variant: "side" | "bar" }) {
  const path = usePathname() ?? "";
  return (
    <ul className={variant === "side" ? "admin-nav" : "admin-tabbar-list"}>
      {ITEMS.map(({ href, label, Icon, match }) => {
        const on = match(path);
        return (
          <li key={href}>
            <Link href={href} className={variant === "side" ? "admin-nav-link" : "admin-tab"} aria-current={on ? "page" : undefined}>
              <Icon aria-hidden="true" size={variant === "side" ? 18 : 20} strokeWidth={1.8} />
              <span>{label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
