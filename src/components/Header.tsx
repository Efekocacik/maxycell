"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { gsap } from "@/lib/gsap";
import { Menu, ShoppingBag, X } from "lucide-react";
import { Logo } from "./Logo";
import { useCart, selectCount } from "@/store/cart";

const nav = [
  { href: "/urunler", label: "Tüm Ürünler" },
  { href: "/kategori/lityum-dugme", label: "Lityum CR" },
  { href: "/kategori/alkalin-dugme", label: "Alkalin AG" },
  { href: "/kategori/ozel-alkalin", label: "Özel Boy" },
  { href: "/hakkimizda", label: "Hakkımızda" },
  { href: "/iletisim", label: "İletişim" },
];

export function Header() {
  const pathname = usePathname();
  const count = useCart(selectCount);
  const openCart = useCart((s) => s.open);
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const badge = useRef<HTMLSpanElement>(null);
  const mounted = useRef(false);
  const dark = pathname === "/";

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }
    if (badge.current && count > 0) {
      gsap.fromTo(badge.current, { scale: 1.6, backgroundColor: "#4da3ff" }, { scale: 1, backgroundColor: "#1567e6", duration: 0.6, ease: "elastic.out(1, 0.45)" });
    }
  }, [count]);

  return (
    <header
      data-theme={dark ? "dark" : "light"}
      className={`sticky top-0 z-40 transition-all duration-300 ${
        dark
          ? scrolled
            ? "bg-night/70 backdrop-blur-2xl border-b border-white/10 text-white"
            : "bg-night text-white"
          : scrolled
            ? "bg-white/80 backdrop-blur-xl border-b border-line shadow-[0_1px_0_rgba(11,19,36,0.03)]"
            : "bg-transparent"
      }`}
    >
      <div className="container-x flex h-16 sm:h-[72px] items-center justify-between gap-4">
        <Logo light={dark} />

        <nav className="hidden lg:flex items-center gap-1" aria-label="Ana menü">
          {nav.map((n) => {
            const active = pathname === n.href || (n.href !== "/" && pathname.startsWith(n.href));
            return (
              <Link
                key={n.href}
                href={n.href}
                className={`px-3.5 py-2 rounded-full text-sm font-medium transition-colors ${
                  dark
                    ? active ? "bg-white/15 text-white" : "text-white/75 hover:bg-white/10 hover:text-white"
                    : active ? "bg-ink text-white" : "text-ink-2 hover:bg-surface-2 hover:text-ink"
                }`}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <Link href="/urunler" className={`hidden sm:inline-flex btn !py-2.5 !px-4 text-sm ${dark ? "btn-glass" : "btn-night"}`}>
            Hemen Al
          </Link>
          <button
            type="button"
            onClick={openCart}
            className={`relative inline-flex items-center justify-center h-11 w-11 rounded-full border transition-colors ${
              dark ? "border-white/15 bg-white/10 text-white hover:bg-white/20" : "border-line bg-white hover:border-blue hover:text-blue"
            }`}
            aria-label={`Sepet, ${count} ürün`}
          >
            <ShoppingBag size={20} />
            {count > 0 && (
              <span
                ref={badge}
                className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-blue text-white text-[11px] font-bold grid place-items-center"
              >
                {count}
              </span>
            )}
          </button>
          <button
            type="button"
            className={`lg:hidden inline-flex items-center justify-center h-11 w-11 rounded-full border ${dark ? "border-white/15 bg-white/10 text-white" : "border-line bg-white"}`}
            aria-label="Menü"
            aria-expanded={menu}
            onClick={() => setMenu((m) => !m)}
          >
            {menu ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {menu && (
        <div className={`lg:hidden border-t backdrop-blur-xl ${dark ? "border-white/10 bg-night/95 text-white" : "border-line bg-white/95"}`}>
          <nav className="container-x py-3 flex flex-col" aria-label="Mobil menü">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} onClick={() => setMenu(false)} className={`py-3 text-base font-medium border-b last:border-0 ${dark ? "border-white/10" : "border-line"}`}>
                {n.label}
              </Link>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}
