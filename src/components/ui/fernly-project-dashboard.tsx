"use client";
/**
 * Fernly dashboard kit, adapted for the Maxycell owner panel (/yonetim): the panel shell (sidebar, top bar, phone tab
 * bar, notifications, theme) and the building blocks the dashboard views share (cards, figures, bars, gauge).
 *
 * The original template kept every page in one component with made-up data; here each section is a real route under
 * /yonetim, the server loads the data (src/lib/adminPanelData.ts) and these components only draw it. Colours live in
 * globals.css (`.fy-*`, inside @layer components) so Tailwind utilities still override them.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useSyncExternalStore,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import Link from "next/link";
import Form from "next/form";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, animate, motion, useAnimate, useReducedMotion, type Variants } from "motion/react";
import { usePrefersReducedMotion } from "@/lib/usePrefersReducedMotion";
import {
  ArrowUpRight,
  Bell,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Ellipsis,
  LayoutDashboard,
  Moon,
  ReceiptText,
  Search,
  Settings,
  SquareKanban,
  Sun,
  Tags,
  Truck,
  Workflow,
  X,
  type LucideIcon,
} from "lucide-react";
import { accentHex, uiCookie, type PanelAccent, type PanelTheme } from "@/lib/adminUi";
import type { PanelNotice } from "@/lib/adminDashboard";

/* ----------------------------------------------------------------- motion */

export const E_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const E_P4: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const E_IN: [number, number, number, number] = [0.4, 0, 1, 1];
export const E_INOUT: [number, number, number, number] = [0.65, 0, 0.35, 1];

export const viewV: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.08 } },
};
export const cardV: Variants = {
  hidden: { opacity: 0, y: 28, scale: 0.985 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.75, ease: E_OUT } },
};
export const fileV: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: E_OUT } },
};
export const rowV: Variants = {
  hidden: { opacity: 0, x: 18 },
  show: (i: number) => ({ opacity: 1, x: 0, transition: { duration: 0.5, ease: E_OUT, delay: 0.45 + i * 0.045 } }),
};

/* ---------------------------------------------------------------- context */

interface PanelCtx {
  theme: PanelTheme;
  accent: PanelAccent;
  setTheme: (t: PanelTheme) => void;
  setAccent: (a: PanelAccent) => void;
  say: (msg: string) => void;
}
const Ctx = createContext<PanelCtx | null>(null);
export function usePanel(): PanelCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("usePanel outside FernlyShell");
  return c;
}

/* ------------------------------------------------------------------ atoms */

const initials = (s: string) =>
  s
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toLocaleUpperCase("tr-TR"))
    .join("");

export function Avatar({ name, tint = "#f4c9b4", size = 44 }: { name: string; tint?: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="grid flex-none place-items-center rounded-full font-semibold tracking-[0.02em] text-[rgb(19_26_21/0.78)]"
      style={{ width: size, height: size, background: tint, fontSize: Math.round(size * 0.31) }}
    >
      {initials(name)}
    </span>
  );
}

/** The page title, letters rising into place (the accessible name is the plain text). */
export function RiseTitle({ text }: { text: string }) {
  const words = text.split(" ");
  let n = 0;
  return (
    <h1 aria-label={text} className="text-[28px] font-semibold leading-[1.1] tracking-[-0.035em] sm:text-[34px] xl:text-[38px]">
      {words.map((w, wi) => (
        <span key={wi}>
          {wi > 0 ? " " : null}
          <span aria-hidden="true" className="-mb-[0.08em] inline-block overflow-hidden pb-[0.08em] align-top">
            {[...w].map((c, ci) => {
              const i = n++;
              return (
                <motion.span key={ci} className="inline-block" initial={{ y: "115%" }} animate={{ y: "0%" }} transition={{ duration: 0.8, ease: E_P4, delay: 0.04 + i * 0.022 }}>
                  {c}
                </motion.span>
              );
            })}
          </span>
        </span>
      ))}
    </h1>
  );
}

export function ViewHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 px-1 sm:mb-6 sm:px-0">
      <div className="min-w-0">
        <RiseTitle text={title} />
        {sub ? (
          <motion.p variants={fileV} className="mt-1.5 text-muted-foreground">
            {sub}
          </motion.p>
        ) : null}
      </div>
      {children ? (
        <motion.div variants={fileV} className="flex w-full flex-wrap gap-3 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">
          {children}
        </motion.div>
      ) : null}
    </div>
  );
}

export function useCountUp(to: number, { duration = 1.3, delay = 0.35 }: { duration?: number; delay?: number } = {}) {
  // Not motion's useReducedMotion: it reads the media query in the first client render, so the figure would differ from
  // the server HTML for a reduced-motion visitor (hydration error #418). This one is false until hydrated.
  const reduce = usePrefersReducedMotion();
  const [v, setV] = useState(reduce ? to : 0);
  const cur = useRef(reduce ? to : 0);
  const first = useRef(true);
  useEffect(() => {
    if (reduce) {
      cur.current = to;
      return;
    }
    const c = animate(cur.current, to, {
      duration,
      delay: first.current ? delay : 0,
      ease: E_OUT,
      onUpdate: (x) => {
        cur.current = x;
        setV(x);
      },
    });
    first.current = false;
    return () => c.stop();
  }, [to, reduce, duration, delay]);
  return reduce ? to : v;
}

/** The time in whole seconds, ticking every second in the browser; null while the server renders (and on hydration). */
const subscribeClock = (cb: () => void) => {
  const id = window.setInterval(cb, 1000);
  return () => window.clearInterval(id);
};
export function useNowSeconds(): number | null {
  return useSyncExternalStore(subscribeClock, () => Math.floor(Date.now() / 1000), () => null);
}

export function CountUp({ value }: { value: number }) {
  return <>{Math.round(useCountUp(value))}</>;
}

export function Card({
  children,
  className = "",
  area,
  label,
  labelledBy,
  lift,
  testId,
}: {
  children: ReactNode;
  className?: string;
  area?: string;
  label?: string;
  labelledBy?: string;
  lift?: boolean;
  testId?: string;
}) {
  return (
    <motion.section
      variants={cardV}
      aria-label={label}
      aria-labelledby={labelledBy}
      data-testid={testId}
      whileHover={lift ? { y: -4, transition: { duration: 0.4, ease: E_OUT } } : undefined}
      style={area ? { gridArea: area } : undefined}
      className={`relative min-w-0 rounded-[20px] bg-card p-[18px] text-foreground shadow-[var(--fy-shadow)] sm:p-5 ${className}`}
    >
      {children}
    </motion.section>
  );
}

export function CardTitle({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h2 id={id} className="text-[18px] font-medium tracking-[-0.02em]">
      {children}
    </h2>
  );
}

/** A small outlined pill link ("Tümü", "Fiyat kontrol"). */
export function ChipLink({ href, children, icon: Icon }: { href: string; children: ReactNode; icon?: LucideIcon }) {
  return (
    <Link href={href} className="fy-chip fy-focus inline-flex h-9 flex-none items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-sm font-medium transition-colors">
      {Icon ? <Icon className="h-[15px] w-[15px]" strokeWidth={2} aria-hidden="true" /> : null}
      {children}
    </Link>
  );
}

/** Segmented filter (one choice), the selected pill slides between options. */
export function Seg<T extends string>({ options, value, onChange, label, id }: { options: { id: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void; label: string; id: string }) {
  return (
    <div role="group" aria-label={label} className="fy-noscroll relative inline-flex max-w-full gap-0.5 overflow-x-auto rounded-full bg-card p-[5px] shadow-[var(--fy-shadow)]">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.id)}
            className={`fy-focus-in relative h-10 flex-none whitespace-nowrap rounded-full px-[18px] text-sm font-medium transition-colors duration-200 ${on ? "text-[#f2f8f4]" : "text-muted-foreground hover:text-foreground"}`}
          >
            {on ? <motion.span layoutId={`${id}-pill`} className="fy-primary absolute inset-0 rounded-full" transition={{ type: "spring", bounce: 0, duration: 0.45 }} /> : null}
            <span className="relative">
              {o.label}
              {o.count !== undefined ? <span className="ml-1.5 opacity-70">{o.count}</span> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export interface Trend {
  dir: "up" | "down" | "flat";
  text: string;
}

/**
 * A figure card. The whole card is a link (the arrow is its visible sign); `testId` names the card, `testId-count` the
 * figure and `testId-revenue` the line under it.
 */
export function StatCard({
  title,
  value,
  unit,
  note,
  trend,
  hero,
  area,
  href,
  testId,
  hint,
}: {
  title: string;
  /** null: the figure is not known (shown as a dash; say why in `note`). */
  value: number | null;
  unit?: string;
  note: ReactNode;
  trend?: Trend;
  hero?: boolean;
  area: string;
  href: string;
  testId?: string;
  hint?: string;
}) {
  return (
    <motion.article
      variants={cardV}
      whileHover={{ y: -4, transition: { duration: 0.4, ease: E_OUT } }}
      style={{ gridArea: area }}
      data-testid={testId}
      className={`group relative flex min-h-[150px] min-w-0 flex-col rounded-[20px] p-[18px] shadow-[var(--fy-shadow)] sm:p-5 xl:min-h-[164px] ${hero ? "fy-hero" : "bg-card text-foreground"}`}
    >
      <div className="relative z-[1] flex items-start justify-between gap-2.5">
        <h2 className="text-[14.5px] font-medium tracking-[-0.015em] sm:text-[16.5px]">{title}</h2>
        <span
          aria-hidden="true"
          className={`grid h-[30px] w-[30px] flex-none place-items-center rounded-full transition-[transform,background-color,color] duration-300 [transition-timing-function:cubic-bezier(.22,1,.36,1)] group-hover:rotate-45 sm:h-[38px] sm:w-[38px] ${
            hero ? "bg-[#f1f8f3] text-[var(--fy-950)]" : "shadow-[inset_0_0_0_1.5px_currentColor] group-hover:bg-foreground group-hover:text-card"
          }`}
        >
          <ArrowUpRight className="h-4 w-4 sm:h-5 sm:w-5" />
        </span>
      </div>
      <p className="relative z-[1] mb-2 mt-auto pt-3 text-[40px] font-semibold leading-none tracking-[-0.04em] sm:text-[46px]" data-testid={testId ? `${testId}-count` : undefined}>
        {value === null ? <span aria-label="bilinmiyor">—</span> : <CountUp value={value} />}
        {/* a real space (in the small type), so the figure reads "2 sipariş", not "2sipariş" */}
        {unit && value !== null ? <span className="ml-1 text-[15px] font-medium tracking-normal opacity-70">{` ${unit}`}</span> : null}
      </p>
      <p className={`relative z-[1] flex flex-wrap items-center gap-2 text-[12px] sm:text-[13px] ${hero ? "text-[#cfe9da]" : "text-muted-foreground"}`}>
        {trend ? (
          <span className="inline-flex items-center gap-px rounded-[5px] px-1 text-[10.5px] leading-4 shadow-[inset_0_0_0_1px_currentColor]" title="Önceki 7 güne göre">
            {trend.text}
            {trend.dir === "up" ? <ChevronUp className="h-2.5 w-2.5" strokeWidth={2.6} /> : trend.dir === "down" ? <ChevronDown className="h-2.5 w-2.5" strokeWidth={2.6} /> : null}
          </span>
        ) : null}
        <span data-testid={testId ? `${testId}-revenue` : undefined}>{note}</span>
      </p>
      <Link href={href} aria-label={hint ?? `${title}: siparişleri aç`} className="fy-focus absolute inset-0 z-[2] rounded-[inherit]" />
    </motion.article>
  );
}

export interface Bar {
  key: string;
  /** Under the bar ("Pzt"). */
  label: string;
  /** Screen readers: the whole sentence. */
  full: string;
  /** 0..100: bar height. */
  pct: number;
  /** In the bubble above the selected bar. */
  tip: string;
  kind: "empty" | "light" | "mid" | "strong";
}

/** Bars with a bubble that follows the hovered / focused bar (starts on `initial`). */
export function BarsCard({ title, bars, initial, area, caption, children }: { title: string; bars: Bar[]; initial: number; area?: string; caption?: string; children?: ReactNode }) {
  const cardRef = useRef<HTMLElement | null>(null);
  const barRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const [sel, setSel] = useState(initial);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [ready, setReady] = useState(false);
  const id = useId();

  useLayoutEffect(() => {
    const place = () => {
      const c = cardRef.current;
      const b = barRefs.current[sel];
      const t = tipRef.current;
      if (!c || !b || !t) return;
      const cr = c.getBoundingClientRect();
      const br = b.getBoundingClientRect();
      const x = Math.min(Math.max(br.left + br.width / 2 - cr.left - t.offsetWidth / 2, 8), cr.width - t.offsetWidth - 8);
      setPos({ x, y: br.top - cr.top - t.offsetHeight - 12 });
    };
    place();
    const c = cardRef.current;
    if (!c) return;
    const ro = new ResizeObserver(place);
    ro.observe(c);
    return () => ro.disconnect();
  }, [sel, ready, bars]);

  useEffect(() => {
    const t = window.setTimeout(() => setReady(true), 900);
    return () => window.clearTimeout(t);
  }, []);

  const b = bars[sel];
  return (
    <motion.section
      ref={(el: HTMLElement | null) => {
        cardRef.current = el;
      }}
      variants={cardV}
      style={area ? { gridArea: area } : undefined}
      aria-labelledby={`${id}-h`}
      className="relative flex min-w-0 flex-col rounded-[20px] bg-card p-[18px] text-foreground shadow-[var(--fy-shadow)] sm:p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <CardTitle id={`${id}-h`}>{title}</CardTitle>
        {children}
      </div>
      {caption ? <p className="sr-only">{caption}</p> : null}
      <ol className="mt-5 grid min-h-[170px] flex-1 gap-2 sm:gap-3 xl:min-h-[150px]" style={{ gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` }}>
        {bars.map((bar, i) => (
          <li key={bar.key} className="grid min-w-0 grid-rows-[1fr_auto] gap-2.5">
            <button
              ref={(el) => {
                barRefs.current[i] = el;
              }}
              type="button"
              aria-label={bar.full}
              aria-pressed={sel === i}
              onPointerEnter={() => setSel(i)}
              onFocus={() => setSel(i)}
              onClick={() => setSel(i)}
              style={{ height: `${Math.max(bar.pct, 0)}%` }}
              className="fy-focus relative min-h-10 w-full self-end overflow-hidden rounded-full [-webkit-tap-highlight-color:transparent]"
            >
              <motion.span
                initial={{ y: "101%" }}
                animate={{ y: "0%" }}
                transition={{ duration: 1, ease: E_P4, delay: 0.5 + i * 0.07 }}
                className={`absolute inset-0 rounded-[inherit] transition-[filter] hover:brightness-110 ${
                  bar.kind === "empty" ? "fy-hatch" : bar.kind === "mid" ? "bg-[var(--fy-700)]" : bar.kind === "light" ? "bg-[var(--fy-400)]" : "bg-[var(--fy-strong)]"
                }`}
              />
            </button>
            <span aria-hidden="true" className={`text-center text-[13px] ${sel === i ? "font-semibold text-foreground" : "text-[var(--fy-faint)]"}`}>
              {bar.label}
            </span>
          </li>
        ))}
      </ol>
      <motion.div
        ref={tipRef}
        aria-hidden="true"
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ x: pos.x, y: pos.y, opacity: ready ? 1 : 0, scale: ready ? 1 : 0.8 }}
        transition={{ x: { duration: 0.45, ease: E_OUT }, y: { duration: 0.45, ease: E_OUT }, opacity: { duration: 0.3 }, scale: { type: "spring", bounce: 0, duration: 0.45 } }}
        className="fy-stem pointer-events-none absolute left-0 top-0 z-[2] whitespace-nowrap rounded-[7px] bg-card px-2 py-[3px] text-[11px] font-semibold shadow-[0_0_0_1px_var(--border),0_6px_16px_-8px_rgb(19_26_21/0.35)]"
      >
        {b?.tip}
      </motion.div>
    </motion.section>
  );
}

/** One rolling digit (time and counters). */
export function Digit({ d }: { d: number }) {
  return (
    <span className="inline-block h-[1.15em] overflow-hidden leading-[1.15]">
      <motion.span className="grid" initial={{ y: "0%" }} animate={{ y: `${-d * 10}%` }} transition={{ duration: 0.5, ease: E_OUT }}>
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
          <span key={n} className="h-[1.15em]">
            {n}
          </span>
        ))}
      </motion.span>
    </span>
  );
}

export interface GaugeSeg {
  key: string;
  value: number;
  /** "solid" accent, "strong" accent, or hatched. */
  look: "solid" | "strong" | "hatch";
}

/** Half-circle gauge: segments in order, `pct` and `caption` in the middle. */
export function Gauge({ segs, pct, caption }: { segs: GaugeSeg[]; pct: number; caption: string }) {
  const raw = useId();
  const pid = `fy-hatch-${raw.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const total = segs.reduce((s, x) => s + x.value, 0);
  const shown = useCountUp(Math.round(pct), { duration: 1.3, delay: 0.5 });
  const lens = segs.map((s) => (total ? (s.value / total) * 100 : 0));
  const parts = segs.map((s, i) => ({ ...s, len: lens[i], off: -lens.slice(0, i).reduce((a, b) => a + b, 0) }));
  const stroke = { solid: "var(--fy-700)", strong: "var(--fy-strong)", hatch: `url(#${pid})` };
  const D = "M32 120a98 98 0 0 1 196 0";
  return (
    <div className="relative mx-auto mt-3 grid w-full max-w-[290px] flex-1 place-items-end">
      <svg viewBox="0 0 260 142" className="h-auto w-full overflow-visible" aria-hidden="true">
        <defs>
          <pattern id={pid} patternUnits="userSpaceOnUse" width="8" height="8">
            <rect width="8" height="8" style={{ fill: "var(--card)" }} />
            <path d="M-2 2l4-4M0 8l8-8M6 10l4-4" style={{ stroke: "var(--fy-hatch)", strokeWidth: 2 }} />
          </pattern>
        </defs>
        <path d={D} pathLength={100} fill="none" strokeWidth={44} strokeLinecap="round" style={{ stroke: "var(--muted)" }} />
        {[...parts].reverse().map((s, i) => (
          <motion.path
            key={s.key}
            d={D}
            pathLength={100}
            fill="none"
            strokeWidth={44}
            strokeLinecap="round"
            style={{ stroke: stroke[s.look] }}
            initial={{ strokeDasharray: "0 100", strokeDashoffset: 0, opacity: 0 }}
            animate={{ strokeDasharray: `${s.len} 100`, strokeDashoffset: s.off, opacity: s.len < 0.5 ? 0 : 1 }}
            transition={{ duration: 1.3, ease: E_INOUT, delay: 0.45 + (parts.length - 1 - i) * 0.08 }}
          />
        ))}
      </svg>
      <p className="absolute inset-x-0 bottom-0 grid justify-items-center">
        <span className="text-[44px] font-semibold leading-none tracking-[-0.05em] xl:text-[48px]">{Math.round(shown)}%</span>
        <span className="mt-1 text-[13px] text-muted-foreground">{caption}</span>
      </p>
    </div>
  );
}

/** A big pill link with the magnetic primary look. */
export function PillLink({ href, children, ghost }: { href: string; children: ReactNode; ghost?: boolean }) {
  return (
    <Link
      href={href}
      className={`fy-focus inline-flex h-12 items-center justify-center gap-2.5 whitespace-nowrap rounded-full px-6 text-[15px] font-medium transition-[background-color,box-shadow,color] duration-200 ${ghost ? "fy-ghost" : "fy-primary"}`}
    >
      {children}
    </Link>
  );
}

/* -------------------------------------------------------------------- nav */

interface NavItem {
  href: string;
  label: string;
  short?: string;
  icon: LucideIcon;
  match: (p: string) => boolean;
  badge?: "open";
}

const NAV_GROUPS: { id: string; label: string; items: NavItem[] }[] = [
  {
    id: "menu",
    label: "Menü",
    items: [
      { href: "/yonetim", label: "Özet", icon: LayoutDashboard, match: (p) => p === "/yonetim" },
      { href: "/yonetim/pano", label: "Sipariş panosu", short: "Pano", icon: SquareKanban, match: (p) => p.startsWith("/yonetim/pano"), badge: "open" },
      { href: "/yonetim/siparisler", label: "Siparişler", icon: ReceiptText, match: (p) => p.startsWith("/yonetim/siparis") },
      { href: "/yonetim/takvim", label: "Takvim", icon: CalendarDays, match: (p) => p.startsWith("/yonetim/takvim") },
    ],
  },
  {
    id: "store",
    label: "Mağaza",
    items: [
      { href: "/yonetim/akis", label: "Veri akışı", icon: Workflow, match: (p) => p.startsWith("/yonetim/akis") },
      { href: "/yonetim/fiyat", label: "Fiyat kontrol", icon: Tags, match: (p) => p.startsWith("/yonetim/fiyat") },
    ],
  },
  {
    id: "general",
    label: "Genel",
    items: [{ href: "/yonetim/ayarlar", label: "Ayarlar", icon: Settings, match: (p) => p.startsWith("/yonetim/ayarlar") }],
  },
];
const NAV = NAV_GROUPS.flatMap((g) => g.items);
const PHONE_MAIN = ["/yonetim", "/yonetim/pano", "/yonetim/siparisler"];

function Sidebar({ path, live, openCount, shipCount, completionPct, logout }: { path: string; live: boolean; openCount: number; shipCount: number; completionPct?: number; logout: ReactNode }) {
  const reduce = useReducedMotion();
  const [scope, run] = useAnimate<HTMLSpanElement>();
  const refs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const lastY = useRef<number | null>(null);
  const active = NAV.find((n) => n.match(path))?.href;

  useLayoutEffect(() => {
    const el = active ? refs.current[active] : undefined;
    const rail = scope.current;
    if (!rail) return;
    if (!el) {
      run(rail, { opacity: 0 }, { duration: 0.2 });
      return;
    }
    const y = el.offsetTop + (el.offsetHeight - 40) / 2;
    if (lastY.current === null || reduce) {
      run(rail, { y, opacity: 1 }, { duration: 0 });
      if (lastY.current === null && !reduce) run(rail, { scaleY: [0, 1] }, { duration: 0.6, delay: 0.4, ease: E_OUT });
    } else {
      run(rail, { y, opacity: 1 }, { duration: 0.5, ease: E_INOUT });
    }
    lastY.current = y;
  }, [active, reduce, run, scope]);

  return (
    <motion.aside
      aria-label="Kenar menü"
      initial={{ opacity: 0, x: -24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.7, ease: E_OUT }}
      className="fy-scroll hidden h-full w-[232px] flex-none flex-col overflow-y-auto overscroll-contain rounded-[26px] bg-panel pb-[18px] pt-[22px] lg:flex xl:w-[256px]"
    >
      <Link href="/yonetim" aria-label="Maxycell yönetim: özet" className="fy-focus mx-4 flex items-center gap-3 rounded-2xl px-2.5 py-1">
        <span className="fy-primary grid h-10 w-10 flex-none place-items-center rounded-[12px] text-[17px] font-extrabold tracking-[-0.06em]" aria-hidden="true">
          mx
        </span>
        <span className="grid leading-tight">
          <span className="truncate text-[20px] font-semibold tracking-[-0.03em]">Maxycell</span>
          <span className="text-[11.5px] font-medium uppercase tracking-[0.12em] text-[var(--fy-faint)]">Yönetim</span>
        </span>
      </Link>
      <nav aria-label="Yönetim" className="relative mt-7">
        <span ref={scope} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 z-[1] h-10 w-[5px] origin-center rounded-r-md bg-[var(--fy-700)] opacity-0" />
        {NAV_GROUPS.map((g, gi) => (
          <div key={g.id} className={gi ? "mt-5" : ""}>
            <p className="px-7 pb-2.5 text-xs font-medium uppercase tracking-[0.06em] text-[var(--fy-faint)]">{g.label}</p>
            <ul>
              {g.items.map((n) => {
                const on = n.href === active;
                const Icon = n.icon;
                return (
                  <li key={n.href}>
                    <Link
                      ref={(el) => {
                        refs.current[n.href] = el;
                      }}
                      href={n.href}
                      aria-current={on ? "page" : undefined}
                      className={`fy-focus-in relative flex w-full items-center gap-3.5 px-7 py-2.5 text-left text-[15.5px] transition-colors duration-200 ${on ? "font-semibold text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                    >
                      <Icon className={`h-[21px] w-[21px] flex-none transition-colors ${on ? "text-[var(--fy-mark)]" : ""}`} strokeWidth={1.7} aria-hidden="true" />
                      {n.label}
                      {n.badge === "open" && openCount > 0 ? (
                        <motion.span
                          key={openCount}
                          initial={{ scale: 0.6 }}
                          animate={{ scale: 1 }}
                          transition={{ type: "spring", bounce: 0, duration: 0.45 }}
                          className="ml-auto rounded-md bg-[var(--fy-950)] px-[7px] py-0.5 text-[10.5px] font-semibold text-[#f0f7f2]"
                        >
                          {openCount}
                          <span className="sr-only"> açık sipariş</span>
                        </motion.span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="fy-swirl mx-[18px] mt-auto rounded-[20px] px-4 pb-4 pt-[18px]" data-testid="side-ship-card">
        <span className="grid h-[26px] w-[26px] place-items-center rounded-full bg-[#eef6f1] text-[#071a10]">
          <Truck className="h-[14px] w-[14px]" strokeWidth={2} aria-hidden="true" />
        </span>
        {live ? (
          <>
            <p className="mt-3 max-w-[10em] text-[19px] leading-[1.15] tracking-[-0.02em]">{shipCount ? `${shipCount} sipariş kargo bekliyor` : "Kargolanacak sipariş yok"}</p>
            {completionPct !== undefined ? (
              <>
                <p className="mt-1.5 text-xs text-[#b9d4c3]">Son 30 gün: %{completionPct} tamamlandı</p>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[rgb(238_246_241/0.18)]">
                  <motion.div className="h-full origin-left rounded-full bg-[#eef6f1]" initial={{ scaleX: 0 }} animate={{ scaleX: completionPct / 100 }} transition={{ duration: 1, ease: E_OUT, delay: 0.6 }} />
                </div>
              </>
            ) : null}
          </>
        ) : (
          <>
            {/* Without a store key the log only knows each order's status at the time it was placed. */}
            <p className="mt-3 max-w-[11em] text-[17px] leading-[1.2] tracking-[-0.02em]">Kargo durumu görünmüyor</p>
            <p className="mt-1.5 text-xs text-[#b9d4c3]">Mağaza anahtarı eklenince kargolanacak siparişler burada sayılır.</p>
          </>
        )}
        <Link href="/yonetim/pano" className="mt-5 block w-full rounded-full bg-[var(--fy-800)] p-2.5 text-center text-[13.5px] font-semibold text-inherit transition-colors hover:bg-[var(--fy-700)] focus-visible:shadow-[0_0_0_2px_#eef6f1] focus-visible:outline-none">
          Panoyu aç
        </Link>
      </div>
      <div className="mx-[18px] mt-3 flex items-center justify-between gap-2 px-1">{logout}</div>
    </motion.aside>
  );
}

function TabBar({ path, openCount }: { path: string; openCount: number }) {
  // Open on the page it was opened on: a navigation closes it without an effect.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  const setOpen = useCallback((v: boolean | ((o: boolean) => boolean)) => setOpenOn((cur) => ((typeof v === "function" ? v(cur === path) : v) ? path : null)), [path]);
  const moreRef = useRef<HTMLButtonElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const sheetId = useId();
  const main = NAV.filter((n) => PHONE_MAIN.includes(n.href));
  const more = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((n) => !PHONE_MAIN.includes(n.href)) })).filter((g) => g.items.length > 0);
  const activeHref = NAV.find((n) => n.match(path))?.href;
  const moreOn = activeHref !== undefined && !PHONE_MAIN.includes(activeHref);

  useEffect(() => {
    if (!open) return;
    sheetRef.current?.querySelector<HTMLElement>("a")?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        moreRef.current?.focus();
      }
    };
    const mq = window.matchMedia("(min-width: 1024px)");
    const wide = () => mq.matches && setOpen(false);
    document.addEventListener("keydown", key);
    mq.addEventListener("change", wide);
    return () => {
      document.removeEventListener("keydown", key);
      mq.removeEventListener("change", wide);
    };
  }, [open, setOpen]);

  const cell = (on: boolean) =>
    `fy-focus-in relative flex h-14 w-full flex-col items-center justify-center gap-1 rounded-full text-[11.5px] font-semibold leading-none transition-colors sm:text-[12.5px] ${on ? "text-[#f2f8f4]" : "text-muted-foreground hover:text-foreground"}`;
  const pill = <motion.span layoutId="fy-tab-pill" className="fy-primary absolute inset-0 rounded-full" transition={{ type: "spring", bounce: 0, duration: 0.45 }} />;

  return (
    <div className="lg:hidden">
      <AnimatePresence>
        {open ? (
          <motion.button
            key="scrim"
            type="button"
            tabIndex={-1}
            aria-label="Menüyü kapat"
            onClick={() => setOpen(false)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[39] cursor-default bg-[rgb(13_24_17/0.32)] backdrop-blur-[2px]"
          />
        ) : null}
      </AnimatePresence>
      <AnimatePresence>
        {open ? (
          <motion.div
            key="sheet"
            ref={sheetRef}
            id={sheetId}
            role="dialog"
            aria-modal="true"
            aria-label="Diğer sayfalar"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98, transition: { duration: 0.16 } }}
            transition={{ type: "spring", bounce: 0, duration: 0.45 }}
            className="fixed inset-x-4 bottom-[calc(92px+env(safe-area-inset-bottom))] z-[41] mx-auto max-w-[360px] origin-bottom-right rounded-[22px] bg-card p-2.5 text-foreground shadow-[var(--fy-pop)]"
          >
            <div className="flex items-center justify-between px-2.5 pb-1 pt-1">
              <p className="text-[15px] font-semibold">Diğer</p>
              <button type="button" onClick={() => setOpen(false)} aria-label="Kapat" className="fy-focus grid h-9 w-9 place-items-center rounded-full text-muted-foreground hover:bg-panel hover:text-foreground">
                <X className="h-[18px] w-[18px]" />
              </button>
            </div>
            {more.map((g) => (
              <div key={g.id} className="mt-1">
                <p className="px-3 pb-1.5 pt-2 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--fy-faint)]">{g.label}</p>
                <ul className="grid gap-0.5">
                  {g.items.map((n) => {
                    const on = n.href === activeHref;
                    const Icon = n.icon;
                    return (
                      <li key={n.href}>
                        <Link
                          href={n.href}
                          aria-current={on ? "page" : undefined}
                          className={`fy-focus-in flex h-12 w-full items-center gap-3 rounded-[14px] px-3 text-left text-[15px] transition-colors ${on ? "bg-[var(--fy-soft)] font-semibold text-foreground" : "text-muted-foreground hover:bg-panel hover:text-foreground"}`}
                        >
                          <Icon className={`h-5 w-5 flex-none ${on ? "text-[var(--fy-mark)]" : ""}`} strokeWidth={1.8} aria-hidden="true" />
                          {n.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </motion.div>
        ) : null}
      </AnimatePresence>
      <nav aria-label="Yönetim" className="fixed inset-x-0 bottom-3 z-40 flex justify-center px-4 pb-[env(safe-area-inset-bottom)]">
        <ul className="grid w-full max-w-[380px] grid-cols-4 gap-1 rounded-full bg-card p-1.5 shadow-[0_0_0_1px_var(--border),0_18px_40px_-14px_rgb(19_26_21/0.35)]">
          {main.map((n) => {
            const on = n.href === activeHref;
            const Icon = n.icon;
            return (
              <li key={n.href}>
                <Link href={n.href} aria-current={on ? "page" : undefined} className={cell(on)}>
                  {on ? pill : null}
                  <span className="relative">
                    <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                    {n.badge === "open" && openCount > 0 ? (
                      <span className="absolute -right-3.5 -top-1.5 rounded-md bg-[var(--fy-950)] px-1 text-[9.5px] leading-[14px] text-[#f0f7f2] shadow-[0_0_0_2px_var(--card)]">
                        {openCount}
                        <span className="sr-only"> açık sipariş</span>
                      </span>
                    ) : null}
                  </span>
                  <span className="relative">{n.short ?? n.label}</span>
                </Link>
              </li>
            );
          })}
          <li>
            <button ref={moreRef} type="button" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? sheetId : undefined} onClick={() => setOpen((o) => !o)} className={cell(moreOn)}>
              {moreOn ? pill : null}
              <Ellipsis className="relative h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
              <span className="relative">Diğer</span>
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}

/* --------------------------------------------------------- notifications */

/** Which notices this browser has seen (ids), in localStorage; private mode just forgets them. */
const SEEN_KEY = "mxc-admin-seen";
const SEEN_EVENT = "mxc-admin-seen";
const seenRaw = () => {
  try {
    return window.localStorage.getItem(SEEN_KEY) ?? "[]";
  } catch {
    return "[]";
  }
};
const subscribeSeen = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(SEEN_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(SEEN_EVENT, cb);
  };
};
const parseSeen = (raw: string): Set<string> => {
  try {
    const v = JSON.parse(raw);
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
};
const writeSeen = (ids: string[]) => {
  try {
    window.localStorage.setItem(SEEN_KEY, JSON.stringify(ids.slice(-50)));
  } catch {
    /* private mode: unread marks just don't persist */
  }
  window.dispatchEvent(new Event(SEEN_EVENT));
};
const TONE_DOT: Record<PanelNotice["tone"], string> = { blue: "#3b6fe0", orange: "#e0681a", amber: "#d68c14", violet: "#7a4fd6", red: "#d63a3a" };

function Tray({ notices, seen, onRead, onClose, bellRef }: { notices: PanelNotice[]; seen: Set<string>; onRead: () => void; onClose: () => void; bellRef: React.RefObject<HTMLButtonElement | null> }) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const away = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node) && !bellRef.current?.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        bellRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [onClose, bellRef]);
  return (
    <motion.div
      ref={ref}
      role="dialog"
      aria-label="Bildirimler"
      initial={{ opacity: 0, scale: 0.92, y: -8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, y: -4, transition: { duration: 0.15 } }}
      transition={{ type: "spring", bounce: 0, duration: 0.45 }}
      className="fixed inset-x-3 top-[76px] z-50 origin-top-right rounded-[20px] bg-card p-4 text-foreground shadow-[var(--fy-pop)] sm:absolute sm:inset-x-auto sm:right-[-8px] sm:top-[calc(100%+12px)] sm:w-[360px]"
    >
      <div className="mb-2.5 flex items-center justify-between">
        <p className="font-semibold">Yapılacaklar</p>
        {notices.length ? (
          <button type="button" onClick={onRead} className="fy-focus rounded-md text-[13.5px] font-semibold text-[var(--fy-text)] hover:underline hover:underline-offset-[3px]">
            Hepsini okundu say
          </button>
        ) : null}
      </div>
      {notices.length === 0 ? (
        <p className="rounded-[14px] bg-panel p-3 text-[13.5px] text-muted-foreground">Bekleyen iş yok. Yeni sipariş gelince burada görünür.</p>
      ) : (
        <ul className="grid gap-1">
          {notices.map((n, i) => (
            <motion.li key={n.id} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.04 + i * 0.04, duration: 0.3, ease: E_OUT }}>
              <Link
                href={n.href}
                onClick={onClose}
                className={`fy-focus flex w-full items-start gap-3 rounded-[14px] p-2.5 text-left text-[13.5px] leading-[1.4] text-muted-foreground transition-colors hover:bg-panel ${seen.has(n.id) ? "" : "bg-[var(--fy-soft)]"}`}
              >
                <span aria-hidden="true" className="mt-1 h-2.5 w-2.5 flex-none rounded-full" style={{ background: TONE_DOT[n.tone] }} />
                <span>
                  <b className="font-semibold text-foreground">{n.title}</b>
                  <span className="mt-0.5 block text-xs text-[var(--fy-faint)]">{n.detail}</span>
                </span>
              </Link>
            </motion.li>
          ))}
        </ul>
      )}
    </motion.div>
  );
}

/* ------------------------------------------------------------------ shell */

export interface ShellProps {
  email: string;
  theme: PanelTheme;
  accent: PanelAccent;
  /** Order statuses come from the store (a key reads them); false: only the order log, whose statuses are not current. */
  live: boolean;
  /** Pending + on-hold + processing (and custom open statuses), current statuses only. */
  openCount: number;
  shipCount: number;
  /** Completed share of the last 30 days' non-cancelled orders, 0..100; undefined without current statuses. */
  completionPct?: number;
  notices: PanelNotice[];
  /** The Çıkış button (needs the CSRF token, rendered by the server layout). */
  logout: ReactNode;
  children: ReactNode;
}

/**
 * The owner panel's frame: sidebar (wide screens), top bar with search, theme and notifications, the phone's bottom
 * tab bar, and each page's content in the rounded board. Nothing of the storefront is ever rendered here.
 */
export default function FernlyShell({ email, theme: theme0, accent: accent0, live, openCount, shipCount, completionPct, notices, logout, children }: ShellProps) {
  const path = usePathname() ?? "/yonetim";
  const router = useRouter();
  const [theme, setThemeState] = useState<PanelTheme>(theme0);
  const [accent, setAccentState] = useState<PanelAccent>(accent0);
  // The tray is open on the page it was opened on: a navigation closes it.
  const [trayOn, setTrayOn] = useState<string | null>(null);
  const tray = trayOn === path;
  const setTray = useCallback((v: boolean | ((o: boolean) => boolean)) => setTrayOn((cur) => ((typeof v === "function" ? v(cur === path) : v) ? path : null)), [path]);
  const seenText = useSyncExternalStore(subscribeSeen, seenRaw, () => "[]");
  const seen = useMemo(() => parseSeen(seenText), [seenText]);
  const [toast, setToast] = useState<{ id: number; msg: string } | null>(null);
  const bellRef = useRef<HTMLButtonElement | null>(null);
  const boardRef = useRef<HTMLElement | null>(null);
  const dark = theme === "dark";

  useEffect(() => {
    boardRef.current?.scrollTo({ top: 0 });
  }, [path]);
  // A layout is not re-rendered on client navigation, so the sidebar badge, ship card and bell (computed by the layout)
  // would keep the first page's figures. After each move to another page, fetch the tree again so they follow.
  const shownPath = useRef(path);
  useEffect(() => {
    if (shownPath.current === path) return;
    shownPath.current = path;
    router.refresh();
  }, [path, router]);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  const persist = useCallback((t: PanelTheme, a: PanelAccent) => {
    document.cookie = uiCookie(t, a) + (window.location.protocol === "https:" ? "; Secure" : "");
  }, []);
  const ctx = useMemo<PanelCtx>(
    () => ({
      theme,
      accent,
      setTheme: (t) => {
        setThemeState(t);
        persist(t, accent);
      },
      setAccent: (a) => {
        setAccentState(a);
        persist(theme, a);
      },
      say: (msg) => setToast({ id: Date.now(), msg }),
    }),
    [theme, accent, persist],
  );

  const unread = notices.filter((n) => !seen.has(n.id)).length;
  const markRead = () => writeSeen([...new Set([...seen, ...notices.map((n) => n.id)])]);
  const onSearchPage = path.startsWith("/yonetim/siparisler");

  return (
    <Ctx.Provider value={ctx}>
      <MotionConfig reducedMotion="user">
        <div className={`fy-root ${dark ? "fy-dark" : ""} w-full`} style={{ "--fy-a": accentHex(accent) } as CSSProperties} data-testid="admin-shell">
          <a
            href="#admin-main"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:rounded-full focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-semibold"
          >
            İçeriğe geç
          </a>
          <div className="mx-auto flex min-h-[100dvh] w-full max-w-[100rem] gap-[14px] p-2.5 sm:p-[14px] lg:h-[100dvh] lg:min-h-0 lg:overflow-hidden">
            <Sidebar path={path} live={live} openCount={openCount} shipCount={shipCount} completionPct={completionPct} logout={<>
              <span className="min-w-0 truncate text-xs text-[var(--fy-faint)]" title={email} data-testid="admin-user">
                {email}
              </span>
              {logout}
            </>} />

            <div className="flex min-w-0 flex-1 flex-col gap-2.5 sm:gap-[14px] lg:min-h-0">
              <motion.header
                initial={{ opacity: 0, y: -14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, ease: E_OUT, delay: 0.08 }}
                className="relative z-30 flex items-center gap-2 rounded-[22px] bg-panel p-2.5 sm:gap-3 sm:rounded-[26px] sm:px-4 sm:py-3"
              >
                <Link href="/yonetim" aria-label="Maxycell yönetim: özet" className="fy-primary fy-focus grid h-11 w-11 flex-none place-items-center rounded-[12px] text-[15px] font-extrabold tracking-[-0.06em] lg:hidden">
                  <span aria-hidden="true">mx</span>
                </Link>
                <Form action="/yonetim/siparisler" role="search" className="relative min-w-0 flex-1 sm:max-w-[400px]">
                  <label htmlFor="fy-search" className="sr-only">
                    Sipariş ara: numara, ad ya da telefon
                  </label>
                  <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-foreground" aria-hidden="true" />
                  <input
                    key={onSearchPage ? "list" : "other"}
                    id="fy-search"
                    name="q"
                    type="search"
                    autoComplete="off"
                    maxLength={80}
                    placeholder="Sipariş ara: no, ad, telefon"
                    className="h-11 w-full rounded-full border-0 bg-card pl-11 pr-4 text-[15px] text-foreground outline-none placeholder:text-[var(--fy-faint)] focus-visible:shadow-[0_0_0_3px_var(--muted),0_0_0_5px_var(--fy-600)] sm:h-12 sm:pl-12 [&::-webkit-search-cancel-button]:hidden"
                  />
                </Form>
                <div className="ml-auto flex items-center gap-1.5 sm:gap-3">
                  <motion.button
                    type="button"
                    whileHover={{ y: -2 }}
                    onClick={() => ctx.setTheme(dark ? "light" : "dark")}
                    aria-label={dark ? "Açık temaya geç" : "Koyu temaya geç"}
                    className="fy-focus relative grid h-11 w-11 place-items-center overflow-hidden rounded-full bg-card text-foreground sm:h-12 sm:w-12"
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span key={theme} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.3, ease: E_OUT }}>
                        {dark ? <Sun className="h-5 w-5" strokeWidth={1.8} /> : <Moon className="h-5 w-5" strokeWidth={1.8} />}
                      </motion.span>
                    </AnimatePresence>
                  </motion.button>
                  <div className="sm:relative">
                    <motion.button
                      ref={bellRef}
                      type="button"
                      whileHover={{ y: -2 }}
                      onClick={() => setTray((o) => !o)}
                      aria-expanded={tray}
                      aria-label={unread ? `Yapılacaklar, ${unread} yeni` : "Yapılacaklar"}
                      data-testid="notices-bell"
                      className="fy-focus relative grid h-11 w-11 place-items-center rounded-full bg-card text-foreground sm:h-12 sm:w-12"
                    >
                      <Bell className="h-5 w-5" strokeWidth={1.8} />
                      <AnimatePresence>
                        {unread ? (
                          <motion.span
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            exit={{ scale: 0 }}
                            aria-hidden="true"
                            className="absolute right-[11px] top-[10px] h-2 w-2 rounded-full bg-[var(--fy-rose)] shadow-[0_0_0_2px_var(--card)] sm:right-[13px] sm:top-3"
                          />
                        ) : null}
                      </AnimatePresence>
                    </motion.button>
                    <AnimatePresence>{tray ? <Tray notices={notices} seen={seen} bellRef={bellRef} onClose={() => setTray(false)} onRead={markRead} /> : null}</AnimatePresence>
                  </div>
                  <Link href="/yonetim/ayarlar" aria-label={`Hesap ve görünüm: ${email}`} className="fy-focus hidden items-center gap-3 rounded-full py-0.5 pl-0.5 pr-1.5 text-left sm:flex">
                    <Avatar name={email} size={44} />
                    <span className="hidden xl:grid">
                      <span className="max-w-[200px] truncate text-[15px] font-medium leading-tight">Yönetici</span>
                      <span className="max-w-[200px] truncate text-[13px] text-muted-foreground">{email}</span>
                    </span>
                  </Link>
                  <span className="lg:hidden">{logout}</span>
                </div>
              </motion.header>

              <motion.main
                id="admin-main"
                ref={(el: HTMLElement | null) => {
                  boardRef.current = el;
                }}
                className="fy-scroll min-w-0 flex-1 rounded-[22px] bg-panel px-2.5 pb-28 pt-6 text-foreground sm:rounded-[26px] sm:px-[22px] lg:min-h-0 lg:overflow-y-auto lg:pb-[22px]"
              >
                <motion.div key={path} variants={viewV} initial="hidden" animate="show" className="lg:flex lg:min-h-full lg:flex-col">
                  {children}
                </motion.div>
              </motion.main>
            </div>
          </div>

          <TabBar path={path} openCount={openCount} />

          <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[84px] z-[70] flex justify-center px-4 lg:bottom-6">
            <AnimatePresence>
              {toast ? (
                <motion.p
                  key={toast.id}
                  initial={{ opacity: 0, y: 18, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, transition: { duration: 0.3, ease: E_IN } }}
                  transition={{ type: "spring", bounce: 0, duration: 0.45 }}
                  className="max-w-full rounded-full bg-[var(--fy-950)] px-[18px] py-3 text-sm font-medium text-[#f1f8f3] shadow-[0_16px_40px_-14px_rgb(13_58_35/0.6)]"
                >
                  {toast.msg}
                </motion.p>
              ) : null}
            </AnimatePresence>
          </div>
        </div>
      </MotionConfig>
    </Ctx.Provider>
  );
}

/** Re-renders the page with fresh server data (no reload): the "Yenile" buttons. */
export function useRefresh() {
  const router = useRouter();
  const [at, setAt] = useState<number | null>(null);
  const refresh = useCallback(() => {
    setAt(Date.now());
    router.refresh();
  }, [router]);
  return { refresh, at };
}
