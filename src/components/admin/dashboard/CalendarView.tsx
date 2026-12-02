"use client";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { dashRevenue, type DashOrder } from "@/lib/adminDashboard";
import { statusTone } from "@/lib/adminView";
import { formatPrice } from "@/lib/format";
import { CardTitle, ViewHead, cardV, E_IN, E_OUT, fileV } from "@/components/ui/fernly-project-dashboard";
import { PayTile, StatusPill } from "./OverviewView";

/* Calendar days are plain YYYY-MM-DD strings (Istanbul days); the arithmetic is done at UTC noon so no zone can move them. */
const at = (day: string) => new Date(`${day}T12:00:00Z`);
const key = (d: Date) => d.toISOString().slice(0, 10);
const plus = (day: string, n: number) => {
  const d = at(day);
  d.setUTCDate(d.getUTCDate() + n);
  return key(d);
};
const monthStart = (day: string) => `${day.slice(0, 7)}-01`;
const addMonths = (first: string, n: number) => {
  const d = at(first);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  return key(d);
};
const fmtMonth = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "UTC" });
const fmtDow = new Intl.DateTimeFormat("tr-TR", { weekday: "long", timeZone: "UTC" });
const fmtDowShort = new Intl.DateTimeFormat("tr-TR", { weekday: "short", timeZone: "UTC" });
const fmtDayLong = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", timeZone: "UTC" });
const fmtFull = new Intl.DateTimeFormat("tr-TR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const fmtTime = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

/** The colour of a day's dot: the "worst" open state among its orders. */
const TONE_COLOR: Record<string, string> = { pending: "#d68c14", hold: "#e0681a", processing: "#3b5bdb", completed: "var(--fy-600)", cancelled: "var(--fy-hatch)", refunded: "#7a4fd6", failed: "#d63a3a", other: "var(--fy-hatch)" };

/** Orders per Istanbul day: a month grid (Monday first), the chosen day's orders and the month's figures. */
export default function CalendarView({ orders, today }: { orders: DashOrder[]; today: string }) {
  const [month, setMonth] = useState(() => monthStart(today));
  const [dir, setDir] = useState(1);
  const [sel, setSel] = useState(today);
  const [focusSel, setFocusSel] = useState(false);
  const gridRef = useRef<HTMLDivElement | null>(null);

  const byDay = useMemo(() => {
    const m: Record<string, DashOrder[]> = {};
    for (const o of orders) (m[o.day] ??= []).push(o);
    for (const l of Object.values(m)) l.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return m;
  }, [orders]);

  const lead = (at(month).getUTCDay() + 6) % 7; // Monday = 0
  const dim = at(addMonths(month, 1)).getTime() - at(month).getTime();
  const days = Math.round(dim / 86_400_000);
  const total = Math.ceil((lead + days) / 7) * 7;
  const cells = Array.from({ length: total }, (_, i) => plus(month, i - lead));

  const goto = (k: string) => {
    const m = monthStart(k);
    if (m !== month) {
      setDir(m > month ? 1 : -1);
      setMonth(m);
    }
    setSel(k);
  };
  const step = (n: number) => {
    setDir(n);
    const m = addMonths(month, n);
    setMonth(m);
    setSel(m === monthStart(today) ? today : m);
  };

  // Moving into another month swaps the grid, and the old one stays mounted while it animates out ("wait"). Focus the
  // day only once the grid on screen is the new month's; onExitComplete (settled) runs this again when it arrives.
  const [settled, setSettled] = useState(0);
  useEffect(() => {
    if (!focusSel) return;
    const t = window.setTimeout(() => {
      const grid = gridRef.current;
      if (!grid || grid.dataset.month !== month) return;
      grid.querySelector<HTMLButtonElement>(`[data-date="${sel}"]`)?.focus();
      setFocusSel(false);
    }, 30);
    return () => window.clearTimeout(t);
  }, [focusSel, sel, month, settled]);

  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const n = moves[e.key];
    if (n === undefined) return;
    e.preventDefault();
    goto(plus(sel, n));
    setFocusSel(true);
  };

  const agenda = byDay[sel] ?? [];
  const inMonth = orders.filter((o) => o.day.startsWith(month.slice(0, 7)));
  const activeDays = new Set(inMonth.map((o) => o.day)).size;
  const busiest = Object.entries(byDay)
    .filter(([d]) => d.startsWith(month.slice(0, 7)))
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))[0];
  const dow = Array.from({ length: 7 }, (_, i) => fmtDowShort.format(at(plus("2026-11-30", i)))); // 30.11.2026 is a Monday

  return (
    <>
      <ViewHead title="Takvim" sub="Hangi gün kaç sipariş geldi; bir güne dokunun, o günün siparişleri açılsın.">
        <motion.button
          type="button"
          onClick={() => goto(today)}
          className="fy-ghost fy-focus inline-flex h-12 items-center justify-center gap-2.5 whitespace-nowrap rounded-full px-6 text-[15px] font-medium"
        >
          <CalendarDays className="h-5 w-5" aria-hidden="true" />
          Bugün
        </motion.button>
      </ViewHead>
      <div className="fy-cal">
        <motion.section variants={cardV} style={{ gridArea: "month" }} aria-label="Ay" className="flex min-w-0 flex-col rounded-[20px] bg-card p-[18px] shadow-[var(--fy-shadow)] sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 aria-live="polite" className="text-[22px] font-semibold tracking-[-0.03em] first-letter:uppercase">
              {fmtMonth.format(at(month))}
            </h2>
            <div className="flex gap-2">
              <button type="button" aria-label="Önceki ay" onClick={() => step(-1)} className="fy-focus grid h-10 w-10 place-items-center rounded-full bg-panel transition-colors hover:bg-[var(--fy-soft)]">
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button type="button" aria-label="Sonraki ay" onClick={() => step(1)} className="fy-focus grid h-10 w-10 place-items-center rounded-full bg-panel transition-colors hover:bg-[var(--fy-soft)]">
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>
          <div aria-hidden="true" className="mb-2 mt-4 grid grid-cols-7 gap-1 md:gap-1.5">
            {dow.map((d) => (
              <span key={d} className="text-center text-xs font-semibold uppercase tracking-[0.06em] text-[var(--fy-faint)]">
                {d}
              </span>
            ))}
          </div>
          <div className="flex-1 overflow-hidden rounded-[14px]">
            <AnimatePresence mode="wait" initial={false} custom={dir} onExitComplete={() => setSettled((n) => n + 1)}>
              <motion.div
                key={month}
                data-month={month}
                ref={gridRef}
                custom={dir}
                variants={{
                  enter: (d: number) => ({ x: `${d * 6}%`, opacity: 0 }),
                  center: { x: "0%", opacity: 1, transition: { duration: 0.45, ease: E_OUT } },
                  out: (d: number) => ({ x: `${-d * 6}%`, opacity: 0, transition: { duration: 0.2, ease: E_IN } }),
                }}
                initial="enter"
                animate="center"
                exit="out"
                onKeyDown={onKey}
                className="grid h-full auto-rows-[54px] grid-cols-7 gap-1 md:auto-rows-[minmax(84px,1fr)] md:gap-1.5"
                data-testid="calendar-grid"
              >
                {cells.map((k) => {
                  const list = byDay[k] ?? [];
                  const out = k.slice(0, 7) !== month.slice(0, 7);
                  const isToday = k === today;
                  const on = k === sel;
                  const sum = dashRevenue(list);
                  return (
                    <button
                      key={k}
                      type="button"
                      data-date={k}
                      aria-pressed={on}
                      tabIndex={on ? 0 : -1}
                      aria-label={`${fmtFull.format(at(k))}${isToday ? ", bugün" : ""}, ${list.length ? `${list.length} sipariş` : "sipariş yok"}`}
                      onClick={() => goto(k)}
                      className={`fy-focus relative flex min-w-0 flex-col items-center gap-[3px] rounded-[12px] p-1 text-left transition-[background-color,box-shadow] duration-200 md:items-start md:gap-1 md:rounded-[14px] md:p-2 ${
                        on ? "bg-card shadow-[inset_0_0_0_2px_var(--fy-600)]" : out ? "bg-transparent hover:bg-[var(--fy-soft)]" : "bg-panel hover:bg-[var(--fy-soft)]"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`grid h-7 w-7 place-items-center rounded-full text-[13px] font-semibold md:h-[30px] md:w-[30px] md:text-sm ${isToday ? "bg-[var(--fy-700)] text-[#f2f8f4]" : out ? "text-[var(--fy-faint)] opacity-60" : ""}`}
                      >
                        {Number(k.slice(8))}
                      </span>
                      <span aria-hidden="true" className="flex flex-wrap gap-1 md:hidden">
                        {list.slice(0, 3).map((o) => (
                          <span key={o.id} className="h-[7px] w-[7px] rounded-full" style={{ background: TONE_COLOR[statusTone(o.status)] }} />
                        ))}
                      </span>
                      {list.length ? (
                        <span aria-hidden="true" className="hidden w-full min-w-0 flex-col gap-1 md:flex">
                          <span className="block max-w-full truncate rounded-md bg-[var(--fy-soft)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--fy-text)]">{list.length} sipariş</span>
                          {sum ? <span className="block truncate px-1.5 text-[11px] font-medium text-muted-foreground">{formatPrice(sum)}</span> : null}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </motion.div>
            </AnimatePresence>
          </div>
          <p className="mt-4 text-[12.5px] text-muted-foreground">Tutar: hazırlanan, tamamlanan ve ödemesi alınan siparişler (iptal ve iade sayılmaz).</p>
        </motion.section>

        <motion.section variants={cardV} style={{ gridArea: "agenda" }} aria-labelledby="fy-agenda-h" className="min-w-0 rounded-[20px] bg-card p-[18px] shadow-[var(--fy-shadow)] sm:p-5" data-testid="calendar-agenda">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={sel} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }} transition={{ duration: 0.4, ease: E_OUT }}>
              <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[var(--fy-text)]">
                {fmtDow.format(at(sel))}
                {sel === today ? " · Bugün" : ""}
              </p>
              <h2 id="fy-agenda-h" className="mt-0.5 text-[28px] font-semibold tracking-[-0.035em]">
                {fmtDayLong.format(at(sel))}
              </h2>
              {agenda.length ? (
                <ol className="mt-4 grid gap-2.5">
                  {agenda.map((o, i) => (
                    <motion.li key={o.id} initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.45, ease: E_OUT, delay: 0.05 + i * 0.04 }}>
                      <Link href={`/yonetim/siparis/${o.id}`} className="fy-focus grid grid-cols-[52px_1fr_auto] items-center gap-3 rounded-[14px] bg-panel py-3 pl-2 pr-3 transition-colors hover:bg-[var(--fy-soft)]" style={{ borderLeft: `4px solid ${TONE_COLOR[statusTone(o.status)]}` }}>
                        <span className="text-[12.5px] font-semibold text-muted-foreground">{fmtTime.format(new Date(o.createdAt))}</span>
                        <span className="min-w-0">
                          <span className="block truncate text-[14.5px] font-semibold leading-[1.3]">
                            #{o.number} · <span className="font-medium">{o.customer}</span>
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-muted-foreground">{o.lines}</span>
                          <span className="mt-1.5 block">
                            <StatusPill status={o.status} />
                          </span>
                        </span>
                        <span className="grid justify-items-end gap-1.5">
                          <PayTile payment={o.payment} size={28} />
                          <span className="text-[13px] font-semibold">{formatPrice(o.total)}</span>
                        </span>
                      </Link>
                    </motion.li>
                  ))}
                </ol>
              ) : (
                <p className="mt-4 text-[13.5px] text-[var(--fy-faint)]">Bu gün sipariş yok.</p>
              )}
            </motion.div>
          </AnimatePresence>
        </motion.section>

        <motion.section variants={cardV} style={{ gridArea: "next" }} aria-labelledby="fy-month-h" className="min-w-0 rounded-[20px] bg-card p-[18px] shadow-[var(--fy-shadow)] sm:p-5" data-testid="calendar-month">
          <CardTitle id="fy-month-h">{month === monthStart(today) ? "Bu ay" : fmtMonth.format(at(month))}</CardTitle>
          <motion.dl variants={fileV} className="mt-3 grid grid-cols-2 gap-2.5">
            {[
              { k: "Sipariş", v: String(inMonth.length) },
              { k: "Tutar", v: formatPrice(dashRevenue(inMonth)) },
              { k: "Siparişli gün", v: String(activeDays) },
              { k: "En yoğun gün", v: busiest ? `${fmtDayLong.format(at(busiest[0]))} (${busiest[1].length})` : "-" },
            ].map((x) => (
              <div key={x.k} className="rounded-[14px] bg-panel p-3">
                <dt className="text-xs font-semibold text-[var(--fy-faint)]">{x.k}</dt>
                <dd className="mt-1 text-[17px] font-semibold tracking-[-0.02em]">{x.v}</dd>
              </div>
            ))}
          </motion.dl>
          {busiest ? (
            <button type="button" onClick={() => goto(busiest[0])} className="fy-chip fy-focus mt-3 inline-flex h-9 items-center rounded-full px-3.5 text-sm font-medium">
              En yoğun güne git
            </button>
          ) : null}
        </motion.section>
      </div>
    </>
  );
}
