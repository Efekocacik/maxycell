"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { Clock, MapPin } from "lucide-react";
import { BOARD_COLUMNS, boardColumn, boardProgress, type BoardColumnId, type DashOrder } from "@/lib/adminDashboard";
import { PAYMENT_LABEL } from "@/lib/adminView";
import type { PaymentMethod } from "@/lib/types";
import { formatPrice } from "@/lib/format";
import { Seg, ViewHead, cardV, E_OUT, fileV } from "@/components/ui/fernly-project-dashboard";
import { PayTile, StatusPill, whenShort } from "./OverviewView";

type PayFilter = "all" | "card" | "door" | "bacs";
const DOOR: PaymentMethod[] = ["cod", "cod_card"];
const matches = (o: DashOrder, f: PayFilter) => f === "all" || (f === "door" ? DOOR.includes(o.payment) : o.payment === f);

const DOT: Record<BoardColumnId, string> = { pending: "#d68c14", "on-hold": "#e0681a", processing: "#3b5bdb", completed: "var(--fy-600)", closed: "var(--fy-hatch)" };
const KNOWN = new Set(["pending", "on-hold", "processing", "completed", "cancelled", "refunded", "failed"]);

const daysBetween = (from: string, to: string) => Math.max(0, Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000));

function OrderCard({ o, col, today }: { o: DashOrder; col: BoardColumnId; today: string }) {
  const age = daysBetween(o.day, today);
  const late = (col === "processing" || col === "on-hold") && age >= 2;
  return (
    <motion.article layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: E_OUT }} className="relative rounded-2xl bg-card shadow-[var(--fy-shadow)]" data-attention={o.attention ? "payment" : undefined}>
      <Link href={`/yonetim/siparis/${o.id}`} className={`fy-focus block rounded-2xl px-3.5 pb-3 pt-3.5 transition-[box-shadow] hover:shadow-[inset_0_0_0_1.5px_var(--fy-400)] ${o.attention ? "shadow-[inset_3px_0_0_#d68c14] focus-visible:shadow-[inset_3px_0_0_#d68c14,0_0_0_3px_var(--card),0_0_0_5px_var(--fy-600)]" : ""}`}>
        <span className="flex items-center gap-2">
          <PayTile payment={o.payment} size={26} />
          <span className="text-[11.5px] font-semibold text-muted-foreground">{PAYMENT_LABEL[o.payment]}</span>
          <span className={`ml-auto inline-flex items-center gap-1 text-[11.5px] font-semibold ${late ? "text-[var(--fy-rose)]" : "text-muted-foreground"}`}>
            <Clock className="h-[13px] w-[13px]" aria-hidden="true" />
            {age === 0 ? "bugün" : `${age} gün`}
          </span>
        </span>
        <span className="mb-2.5 mt-2.5 block text-[14.5px] font-semibold leading-[1.35] tracking-[-0.01em]">
          #{o.number} · <span className="font-medium">{o.customer}</span>
        </span>
        <span className="mb-3 block text-[12.5px] leading-[1.4] text-muted-foreground">{o.lines}</span>
        <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-panel">
          <motion.span className="block h-full origin-left rounded-full bg-[var(--fy-600)]" initial={{ scaleX: 0 }} animate={{ scaleX: boardProgress[col] }} transition={{ duration: 0.7, ease: E_OUT, delay: 0.2 }} />
        </span>
        <span className="mt-3 flex items-center gap-2 whitespace-nowrap text-xs text-muted-foreground">
          <span className="inline-flex min-w-0 items-center gap-1 truncate">
            <MapPin className="h-3.5 w-3.5 flex-none" aria-hidden="true" />
            <span className="truncate">{o.city}</span>
          </span>
          <span className="ml-auto text-[13px] font-semibold text-foreground">{formatPrice(o.total)}</span>
        </span>
        {!KNOWN.has(o.status) || col === "closed" ? (
          <span className="mt-2 block">
            <StatusPill status={o.status} />
          </span>
        ) : null}
        <span className="sr-only">
          {whenShort(o.createdAt, today, o.day)}
          {o.attention ? ", kart ödemesi doğrulanmadı" : ""}
        </span>
      </Link>
    </motion.article>
  );
}

/**
 * Orders by status, as a board: every open order (any age) and the last 30 days' finished ones. Read only: a card
 * opens the order, where the buttons are (they check the store's current status before acting).
 */
export default function BoardView({ orders, today, liveStatus }: { orders: DashOrder[]; today: string; liveStatus: boolean }) {
  const [pay, setPay] = useState<PayFilter>("all");
  const shown = useMemo(() => orders.filter((o) => matches(o, pay)), [orders, pay]);
  const count = (f: PayFilter) => orders.filter((o) => matches(o, f)).length;

  return (
    <>
      <ViewHead
        title="Sipariş panosu"
        sub={liveStatus ? "Durumlar mağazadan güncel. Bir karta dokunun: işlem butonları siparişin sayfasında." : "Son 30 günün siparişleri, verildikleri andaki durumlarıyla (mağaza anahtarı yok: kargolananlar burada güncellenmez). Bir karta dokunun: sipariş açılır."}
      />
      <motion.div variants={fileV} className="mb-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
        <Seg<PayFilter>
          id="fy-pay"
          label="Ödeme türüne göre"
          value={pay}
          onChange={setPay}
          options={[
            { id: "all", label: "Hepsi", count: count("all") },
            { id: "card", label: "Kart", count: count("card") },
            { id: "door", label: "Kapıda", count: count("door") },
            { id: "bacs", label: "Havale", count: count("bacs") },
          ]}
        />
        <p className="px-1 text-sm text-muted-foreground" data-testid="board-count">
          <b className="font-semibold text-foreground">{shown.length}</b> sipariş gösteriliyor
        </p>
      </motion.div>
      <div className="fy-kanban fy-scroll" data-testid="order-board">
        {BOARD_COLUMNS.map((c) => {
          const list = shown.filter((o) => boardColumn(o.status) === c.id);
          const sum = list.reduce((s, o) => s + o.total, 0);
          return (
            <motion.section
              key={c.id}
              variants={cardV}
              data-column={c.id}
              aria-label={`${c.label}, ${list.length} sipariş`}
              className="flex min-h-[420px] min-w-0 flex-col rounded-[20px] bg-[color-mix(in_srgb,var(--card)_55%,transparent)] p-3.5 shadow-[inset_0_0_0_1px_var(--border)]"
            >
              <div className="flex items-center gap-2.5 px-1 pt-1">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: DOT[c.id] }} />
                <h2 className="text-[15px] font-semibold">{c.label}</h2>
                <span className="ml-auto min-w-7 rounded-full bg-card px-2 py-0.5 text-center text-[12.5px] font-semibold shadow-[inset_0_0_0_1px_var(--border)]">{list.length}</span>
              </div>
              <p className="px-1 pb-3 pt-1 text-xs text-[var(--fy-faint)]">
                {c.hint}
                {list.length ? ` · ${formatPrice(sum)}` : ""}
              </p>
              <div className="grid min-h-[60px] min-w-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-3">
                {list.map((o) => (
                  <OrderCard key={o.id} o={o} col={c.id} today={today} />
                ))}
                {list.length === 0 ? <p className="rounded-[14px] px-2.5 py-5 text-center text-[13px] text-[var(--fy-faint)] shadow-[inset_0_0_0_1.5px_var(--border)]">Bu sütunda sipariş yok</p> : null}
              </div>
            </motion.section>
          );
        })}
      </div>
    </>
  );
}
