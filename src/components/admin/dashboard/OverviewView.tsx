"use client";
import type { ReactNode } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { Banknote, CreditCard, Landmark, PackageCheck, RefreshCw, Store, Truck, Workflow, Clock3, CircleCheck } from "lucide-react";
import type { DashOrder, OverviewData } from "@/lib/adminDashboard";
import { listHref, PAYMENT_LABEL, statusLabel, statusTone } from "@/lib/adminView";
import type { PaymentMethod } from "@/lib/types";
import { formatPrice } from "@/lib/format";
import { BarsCard, Card, CardTitle, ChipLink, Digit, Gauge, PillLink, StatCard, ViewHead, rowV, useNowSeconds, useRefresh, type Bar, type Trend } from "@/components/ui/fernly-project-dashboard";

const DOW = new Intl.DateTimeFormat("tr-TR", { weekday: "short", timeZone: "UTC" });
const DOW_LONG = new Intl.DateTimeFormat("tr-TR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const noonUtc = (day: string) => new Date(`${day}T12:00:00Z`);
const TIME = new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit" });
const DAYTIME = new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export const PAY_ICON: Record<PaymentMethod, { icon: typeof Banknote; tint: string }> = {
  cod: { icon: Banknote, tint: "#cdeccf" },
  cod_card: { icon: CreditCard, tint: "#f5dfb5" },
  card: { icon: CreditCard, tint: "#cfd6f7" },
  bacs: { icon: Landmark, tint: "#e5d3f5" },
};

export function PayTile({ payment, size = 36 }: { payment: PaymentMethod; size?: number }) {
  const { icon: Icon, tint } = PAY_ICON[payment];
  return (
    <span aria-hidden="true" className="grid flex-none place-items-center rounded-[10px] text-[rgb(19_26_21/0.78)]" style={{ width: size, height: size, background: tint }}>
      <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
    </span>
  );
}

/** "bugün 14:05", "dün 09:12", else "28.11 16:40". */
export function whenShort(iso: string, today: string, day: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  if (day === today) return `bugün ${TIME.format(d)}`;
  const y = new Date(`${today}T00:00:00Z`);
  y.setUTCDate(y.getUTCDate() - 1);
  if (day === y.toISOString().slice(0, 10)) return `dün ${TIME.format(d)}`;
  return DAYTIME.format(d);
}

export function StatusPill({ status }: { status: string }) {
  return (
    <span className="status-badge" data-tone={statusTone(status)} title={statusTone(status) === "other" ? `Mağazadaki durum: ${status}` : undefined}>
      {statusLabel(status)}
    </span>
  );
}

const pad = (n: number) => String(Math.floor(n)).padStart(2, "0");

/** How old the prices on the site are: counts up from the store's answer (Date header). */
function StoreAgeCard({ datedAt, host, refreshSeconds, live }: { datedAt?: string; host?: string; refreshSeconds: number; live: boolean }) {
  const { refresh, at } = useRefresh();
  const sec = useNowSeconds();
  const now = sec === null ? null : sec * 1000;
  const age = datedAt && now ? Math.max(0, Math.floor((now - Date.parse(datedAt)) / 1000)) : undefined;
  // Hours may take 3+ digits after a long store outage, so the colons go after the hour group, wherever it ends.
  const groups = age === undefined ? undefined : [pad(age / 3600), pad((age % 3600) / 60), pad(age % 60)];
  const digits = groups?.join("").split("").map(Number);
  const hLen = groups?.[0].length ?? 2;
  const busy = at !== null && now !== null && now - at < 2000;
  return (
    <motion.section
      variants={{ hidden: { opacity: 0, y: 28 }, show: { opacity: 1, y: 0, transition: { duration: 0.75, ease: [0.22, 1, 0.36, 1] } } }}
      style={{ gridArea: "tr" }}
      aria-label="Mağaza verisi"
      className="fy-swirl flex min-h-[210px] flex-col rounded-[20px] p-[18px] shadow-[var(--fy-shadow)] sm:p-5"
      data-testid="store-age"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[18px] font-medium tracking-[-0.02em]">Mağaza verisi</h2>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${live ? "bg-[rgb(238_246_241/0.16)]" : "bg-[rgb(255_160_140/0.25)]"}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${live ? "fy-pulse bg-[#8ff0b8] text-[#8ff0b8]" : "bg-[#ffb4a3]"}`} />
          {live ? "canlı" : "bağlı değil"}
        </span>
      </div>
      <p className="mt-1 text-[12.5px] text-[#b9d4c3]">{live ? `Fiyat ve stok ${host ?? "mağaza"} üzerinden; en geç ${refreshSeconds} sn'de bir yenilenir.` : "Mağazaya ulaşılamadı: site son bilinen ya da kendi kayıtlı fiyatlarını gösteriyor."}</p>
      <p role="timer" aria-label={age === undefined ? "Veri yaşı bilinmiyor" : `Fiyatlar ${age} saniye önce okundu`} className="mt-auto flex justify-center pt-3 text-center text-[38px] font-semibold tracking-[-0.02em] xl:text-[40px]">
        {digits ? (
          <span aria-hidden="true" className="flex">
            {digits.map((d, i) => (
              <span key={i} className="flex">
                {i === hLen || i === hLen + 2 ? <span className="px-[0.02em]">:</span> : null}
                <Digit d={d} />
              </span>
            ))}
          </span>
        ) : (
          <span aria-hidden="true">--:--:--</span>
        )}
      </p>
      <p className="text-center text-xs text-[#b9d4c3]">fiyatların yaşı (sa:dk:sn)</p>
      <div className="mt-3 flex justify-center gap-2.5">
        <button
          type="button"
          onClick={refresh}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-[#f1f8f3] px-4 text-sm font-semibold text-[var(--fy-950)] outline-none transition-transform hover:scale-[1.03] focus-visible:shadow-[0_0_0_3px_var(--fy-deep),0_0_0_5px_#f1f8f3]"
        >
          <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} strokeWidth={2.2} aria-hidden="true" />
          Yenile
        </button>
        <Link
          href="/yonetim/akis"
          className="inline-flex h-11 items-center gap-2 rounded-full bg-[rgb(238_246_241/0.14)] px-4 text-sm font-semibold text-[#eef6f1] outline-none transition-colors hover:bg-[rgb(238_246_241/0.22)] focus-visible:shadow-[0_0_0_2px_#f1f8f3]"
        >
          <Workflow className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          Veri akışı
        </Link>
      </div>
    </motion.section>
  );
}

function TodoRow({ i, href, icon, label, hint, value, tone, testId }: { i: number; href: string; icon: ReactNode; label: string; hint: string; value: number; tone: "blue" | "orange" | "amber" | "violet"; testId: string }) {
  const pill = value === 0 ? "text-[var(--fy-text)] bg-[var(--fy-soft)]" : tone === "blue" ? "text-[#2f55c9] bg-[#e8eefd]" : tone === "orange" ? "text-[#a84a0c] bg-[#ffe9da]" : tone === "amber" ? "text-[var(--fy-amber)] bg-[var(--fy-amber-bg)]" : "text-[#5631a8] bg-[#efe8fd]";
  return (
    <motion.li custom={i} variants={rowV}>
      <Link href={href} data-testid={testId} className="fy-focus -mx-2 flex items-center gap-3.5 rounded-[14px] px-2 py-1.5 transition-colors hover:bg-panel">
        <span aria-hidden="true" className="grid h-[42px] w-[42px] flex-none place-items-center rounded-full bg-[var(--fy-soft)] text-[var(--fy-text)]">
          {icon}
        </span>
        <span className="grid min-w-0 flex-1">
          <span className="text-[15px] font-medium">{label}</span>
          <span className="truncate text-[12.5px] text-[var(--fy-faint)]">{hint}</span>
        </span>
        <span className={`flex-none rounded-md px-2.5 py-0.5 text-[13px] font-semibold shadow-[inset_0_0_0_1px_currentColor] ${pill}`} data-testid={`${testId}-value`}>
          {value}
        </span>
      </Link>
    </motion.li>
  );
}

const NEXT_COPY = {
  ship: { verb: "kargoya verilecek", icon: Truck, cta: "Siparişi aç" },
  transfer: { verb: "havalesi bekleniyor", icon: Landmark, cta: "Siparişi aç" },
  card: { verb: "kart ödemesi doğrulanmadı", icon: CreditCard, cta: "Siparişi aç" },
} as const;

export interface OverviewProps {
  data: OverviewData;
  catalog: { comingSoon: number; unbound: number; fromStore: boolean };
  store: { datedAt?: string; host?: string; refreshSeconds: number; live: boolean };
  /** Store answered for the order statuses (a key is set and it could read). */
  liveStatus: boolean;
  banner?: ReactNode;
}

export default function OverviewView({ data, catalog, store, liveStatus, banner }: OverviewProps) {
  const { periods: p, tasks, mix } = data;
  const diff = p.week.count - p.prevWeek.count;
  const trend: Trend = { dir: diff > 0 ? "up" : diff < 0 ? "down" : "flat", text: diff > 0 ? `+${diff}` : String(diff) };
  const max = Math.max(1, ...data.bars.map((b) => b.count));
  const busiest = data.bars.reduce((a, b, i) => (b.count > data.bars[a].count ? i : a), 0);
  const bars: Bar[] = data.bars.map((b, i) => ({
    key: b.day,
    label: b.day === data.today ? "Bugün" : DOW.format(noonUtc(b.day)),
    full: `${DOW_LONG.format(noonUtc(b.day))}: ${b.count} sipariş, ciro ${formatPrice(b.revenue)}`,
    pct: b.count ? 28 + (72 * b.count) / max : 22,
    tip: b.count ? `${b.count} sipariş · ${formatPrice(b.revenue)}` : "Sipariş yok",
    kind: b.count === 0 ? "empty" : b.day === data.today ? "strong" : i === busiest ? "mid" : "light",
  }));
  const next = data.next;
  const NextIcon = next ? NEXT_COPY[next.kind].icon : CircleCheck;
  const pct = mix.total ? (mix.completed / mix.total) * 100 : 0;

  return (
    <>
      <ViewHead title="Özet" sub="Bugün, son 7 ve son 30 gün; sıradaki iş ve son siparişler.">
        <PillLink href="/yonetim/pano">
          <PackageCheck className="h-5 w-5" aria-hidden="true" />
          Sipariş panosu
        </PillLink>
        <PillLink href="/yonetim/fiyat" ghost>
          <Store className="h-5 w-5" aria-hidden="true" />
          Fiyat kontrol
        </PillLink>
      </ViewHead>
      {banner ? <div className="-mt-2 mb-5">{banner}</div> : null}

      <div className="fy-grid">
        <StatCard area="s1" hero title="Bugün" value={p.today.count} unit="sipariş" note={`Ciro ${formatPrice(p.today.revenue)}`} href={listHref({ from: p.today.from, to: p.today.to })} testId="stat-today" hint="Bugünün siparişlerini aç" />
        <StatCard area="s2" title="Son 7 gün" value={p.week.count} unit="sipariş" trend={trend} note={`Ciro ${formatPrice(p.week.revenue)}`} href={listHref({ from: p.week.from, to: p.week.to })} testId="stat-week" hint="Son 7 günün siparişlerini aç" />
        <StatCard area="s3" title="Son 30 gün" value={p.month.count} unit="sipariş" note={`Ciro ${formatPrice(p.month.revenue)}`} href={listHref({ from: p.month.from, to: p.month.to })} testId="stat-month" hint="Son 30 günün siparişlerini aç" />
        <StatCard
          area="s4"
          title="Açık sipariş"
          value={liveStatus ? tasks.open : null}
          note={liveStatus ? "Ödeme, onay ya da kargo bekleyen" : "Güncel durum için mağaza anahtarı gerekli"}
          href="/yonetim/pano"
          testId="stat-open"
          hint="Sipariş panosunu aç"
        />

        <BarsCard area="an" title="Son 7 gün" bars={bars} initial={bars.length - 1} caption="Günlük sipariş sayısı; çizgili sütun: o gün sipariş yok.">
          <span className="text-[13px] text-muted-foreground">günlük sipariş</span>
        </BarsCard>

        <Card area="re" className="flex flex-col" label="Sıradaki iş" testId="next-task">
          <CardTitle>Sıradaki iş</CardTitle>
          {next ? (
            <>
              <p className="mt-5 text-[21px] font-semibold leading-[1.15] tracking-[-0.025em] text-[var(--fy-text)] xl:text-[22px]">
                #{next.order.number} · {next.order.customer}
              </p>
              <p className="mt-1 text-[14.5px] font-medium">{NEXT_COPY[next.kind].verb}</p>
              <p className="mb-5 mt-2 text-[13.5px] text-muted-foreground">
                {formatPrice(next.order.total)} · {PAYMENT_LABEL[next.order.payment]} · {next.waitingDays === 0 ? "bugün geldi" : `${next.waitingDays} gündür bekliyor`}
                {next.queue > 1 ? ` · sırada ${next.queue - 1} sipariş daha` : ""}
              </p>
              <Link href={`/yonetim/siparis/${next.order.id}`} className="fy-primary fy-focus mt-auto inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-full text-[15px] font-medium">
                <NextIcon className="h-5 w-5" aria-hidden="true" />
                {NEXT_COPY[next.kind].cta}
              </Link>
            </>
          ) : (
            <>
              <p className="mt-5 text-[21px] font-semibold leading-[1.15] tracking-[-0.025em] text-[var(--fy-text)]">{liveStatus ? "Bekleyen iş yok" : "Sıra görünmüyor"}</p>
              <p className="mb-5 mt-2 text-[13.5px] text-muted-foreground">
                {liveStatus
                  ? "Kargolanacak, onay bekleyen ya da doğrulanacak sipariş yok."
                  : "Kayıt her siparişin yalnızca verildiği andaki durumunu tutar; hangisinin kargolandığını mağaza anahtarı olmadan bilemeyiz. Siparişleri listeden takip edin."}
              </p>
              <Link href="/yonetim/siparisler" className="fy-ghost fy-focus mt-auto inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-full text-[15px] font-medium">
                <NextIcon className="h-5 w-5" aria-hidden="true" />
                Siparişlere git
              </Link>
            </>
          )}
        </Card>

        <div className="fy-side">
          <Card area="pr" className="fy-grow flex flex-col" label="Son siparişler">
            <div className="flex items-center justify-between gap-3">
              <CardTitle>Son siparişler</CardTitle>
              <ChipLink href="/yonetim/siparisler">Tümü</ChipLink>
            </div>
            {data.latest.length === 0 ? (
              <p className="mt-4 text-[13.5px] text-[var(--fy-faint)]">Henüz sipariş yok. İlk sipariş geldiğinde burada görünür.</p>
            ) : (
              <ul className="fy-scroll mt-4 grid max-h-[300px] gap-1 overflow-y-auto overscroll-contain pr-1" data-testid="latest-orders">
                {data.latest.map((o: DashOrder, i) => (
                  <motion.li key={o.id} custom={i} variants={rowV} data-attention={o.attention ? "payment" : undefined} className={o.attention ? "rounded-[12px] shadow-[inset_3px_0_0_#d68c14]" : ""}>
                    <Link href={`/yonetim/siparis/${o.id}`} className="fy-focus flex items-center gap-3 rounded-[12px] px-1.5 py-1.5 transition-colors hover:bg-panel">
                      <PayTile payment={o.payment} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14.5px] font-medium leading-[1.3]">
                          #{o.number} <span className="font-normal text-muted-foreground">{o.customer}</span>
                        </span>
                        <span className="block truncate text-xs text-[var(--fy-faint)]">
                          {whenShort(o.createdAt, data.today, o.day)} · {o.lines}
                        </span>
                      </span>
                      <span className="grid flex-none justify-items-end gap-1">
                        <span className="text-[13.5px] font-semibold">{formatPrice(o.total)}</span>
                        <StatusPill status={o.status} />
                      </span>
                    </Link>
                  </motion.li>
                ))}
              </ul>
            )}
          </Card>
          <StoreAgeCard datedAt={store.datedAt} host={store.host} refreshSeconds={store.refreshSeconds} live={store.live} />
        </div>

        <Card area="tm" label="Yapılacaklar">
          <div className="flex items-center justify-between gap-3">
            <CardTitle>Yapılacaklar</CardTitle>
            {!liveStatus ? <span className="text-xs text-[var(--fy-faint)]">durumlar sipariş anındaki kayıttan</span> : null}
          </div>
          <ul className="mt-3 grid gap-1">
            <TodoRow i={0} href={listHref({ durum: "processing" })} icon={<Truck className="h-5 w-5" strokeWidth={1.8} />} label="Kargolanacak" hint="Hazırlanıyor: paketlenip kargoya verilecek" value={tasks.toShip} tone="blue" testId="stat-to-ship" />
            <TodoRow i={1} href={listHref({ durum: "on-hold" })} icon={<Landmark className="h-5 w-5" strokeWidth={1.8} />} label="Havale bekleyen" hint="Beklemede: para hesaba geçince onaylayın" value={tasks.onHold} tone="orange" testId="stat-on-hold" />
            <TodoRow
              i={2}
              href={listHref({ odeme: "card" })}
              icon={<CreditCard className="h-5 w-5" strokeWidth={1.8} />}
              label="Kart ödemesi doğrulanmamış"
              hint={liveStatus ? "Mağaza ödemeyi henüz almamış" : "Mağaza anahtarı olmadan sonuç görünmez"}
              value={tasks.cardUnconfirmed}
              tone="amber"
              testId="stat-card-unconfirmed"
            />
            <TodoRow
              i={3}
              href="/yonetim/fiyat"
              icon={<Clock3 className="h-5 w-5" strokeWidth={1.8} />}
              label="Yakında (satışta değil)"
              hint={catalog.fromStore ? `Mağazada olup bağlanmayan Maxycell ürünü: ${catalog.unbound}` : "Mağaza bağlı değil: bağlantı denetlenemedi"}
              value={catalog.comingSoon}
              tone="violet"
              testId="stat-catalog"
            />
          </ul>
        </Card>

        <Card area="pg" className="flex flex-col" label="Sipariş durumları">
          <div className="flex items-baseline justify-between gap-3">
            <CardTitle>Sipariş durumları</CardTitle>
            <span className="text-xs text-[var(--fy-faint)]">son 30 gün</span>
          </div>
          {liveStatus ? (
            <>
              <Gauge
                segs={[
                  { key: "completed", value: mix.completed, look: "solid" },
                  { key: "active", value: mix.active, look: "strong" },
                  { key: "waiting", value: mix.waiting, look: "hatch" },
                ]}
                pct={pct}
                caption="Tamamlandı"
              />
              <ul className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-2 text-[13px] text-muted-foreground" data-testid="status-mix">
                <li className="inline-flex items-center gap-2">
                  <span aria-hidden="true" className="h-4 w-4 rounded-full bg-[var(--fy-700)]" />
                  Tamamlandı {mix.completed}
                </li>
                <li className="inline-flex items-center gap-2">
                  <span aria-hidden="true" className="h-4 w-4 rounded-full bg-[var(--fy-strong)]" />
                  İşlemde {mix.active}
                </li>
                <li className="inline-flex items-center gap-2">
                  <span aria-hidden="true" className="fy-sw-hatch h-4 w-4 rounded-full" />
                  Ödeme bekliyor {mix.waiting}
                </li>
              </ul>
              {mix.closed ? <p className="mt-2 text-center text-xs text-[var(--fy-faint)]">İptal / iade / başarısız: {mix.closed} (sayılmadı)</p> : null}
            </>
          ) : (
            <p className="mt-4 text-[13px] text-muted-foreground" data-testid="status-mix-off">
              Güncel durumlar mağazadan okunur; mağaza anahtarı eklenince son 30 günün tamamlanan, işlemdeki ve ödeme bekleyen
              siparişleri burada görünür.
            </p>
          )}
        </Card>
      </div>
    </>
  );
}
