"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useScroll, useSpring } from "motion/react";
import { Menu, ShoppingBag, X } from "lucide-react";
import { Logo } from "./Logo";
import { useCart, selectCount } from "@/store/cart";
import { duration, ease, spring } from "@/lib/motion";

const nav = [
  { href: "/urunler", label: "Tüm Ürünler" },
  { href: "/kategori/lityum-dugme", label: "Lityum CR" },
  { href: "/kategori/alkalin-dugme", label: "Alkalin AG" },
  { href: "/kategori/ozel-alkalin", label: "Özel Boy" },
  { href: "/hakkimizda", label: "Hakkımızda" },
  { href: "/iletisim", label: "İletişim" },
];

/** Hairline reading-progress bar: the only always-on scroll motion in the chrome. */
function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 30, restDelta: 0.001 });
  return <motion.div aria-hidden className="absolute inset-x-0 bottom-0 h-px origin-left bg-gradient-to-r from-blue-glow via-gold to-blue-glow" style={{ scaleX }} />;
}

export function Header() {
  const pathname = usePathname();
  const count = useCart(selectCount);
  const openCart = useCart((s) => s.open);
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);

  return (
    <header className={`sticky top-0 z-40 transition-colors duration-300 ${scrolled || menu ? "border-b border-line bg-bg/80 backdrop-blur-xl" : "border-b border-transparent bg-transparent"}`}>
      <div className="container-x relative flex h-16 items-center justify-between gap-4 sm:h-[72px]">
        <Logo light />

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Ana menü">
          {nav.map((n) => {
            const active = pathname === n.href || pathname.startsWith(n.href + "/");
            return (
              <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined} className={`relative rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${active ? "text-white" : "text-ink-2 hover:text-white"}`}>
                {active && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-white/10" transition={spring.pop} />}
                <span className="relative">{n.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-cart-button
            onClick={openCart}
            className="relative inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-white transition-colors hover:border-white/30"
            aria-label={`Sepet, ${count} ürün`}
          >
            <ShoppingBag size={20} />
            <AnimatePresence initial={false}>
              {count > 0 && (
                <motion.span
                  key={count}
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.4, opacity: 0, transition: { duration: duration.micro } }}
                  transition={spring.pop}
                  className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-blue px-1 text-[11px] font-bold text-white"
                >
                  {count}
                </motion.span>
              )}
            </AnimatePresence>
          </button>
          <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-white lg:hidden" aria-label="Menü" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
            {menu ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
        <ScrollProgress />
      </div>

      <AnimatePresence>
        {menu && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1, transition: { duration: duration.base, ease: ease.out } }}
            exit={{ height: 0, opacity: 0, transition: { duration: duration.fast, ease: ease.in } }}
            className="overflow-hidden border-t border-line lg:hidden"
          >
            <nav className="container-x flex flex-col py-2" aria-label="Mobil menü">
              {nav.map((n) => (
                <Link key={n.href} href={n.href} onClick={() => setMenu(false)} className="flex min-h-12 items-center border-b border-line text-base font-medium last:border-0">
                  {n.label}
                </Link>
              ))}
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
