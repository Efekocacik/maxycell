import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requirePageSession } from "@/lib/adminAuth";
import { liveOrders, orderRecords } from "@/lib/adminOrders";
import { LIST_KEYS, listHref, ORDERS_PATH, overview, PAYMENT_LABEL, paymentUnconfirmed, shortLines, toRows, type PeriodFigures } from "@/lib/adminView";
import { storeCapability } from "@/lib/wooAdmin";
import { getCatalogReport, getSellableCatalog } from "@/lib/catalog";
import { formatPrice } from "@/lib/format";
import { AdminHeading, PaidChip, StatusBadge, StoreBanner } from "@/components/admin/AdminChrome";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Özet" };

/** Same bound as the order list: live store data for at most this many of the newest orders. */
const LIVE_LIMIT = 500;

const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(d);
};

function PeriodCard({ label, p, testId }: { label: string; p: PeriodFigures; testId: string }) {
  return (
    <Link href={listHref({ from: p.from, to: p.to })} className="admin-stat" data-testid={testId}>
      <span className="admin-stat-label">{label}</span>
      <span className="admin-stat-value" data-testid={`${testId}-count`}>
        {p.count} <span className="admin-stat-unit">sipariş</span>
      </span>
      <span className="admin-stat-sub" data-testid={`${testId}-revenue`}>
        Ciro {formatPrice(p.revenue)}
      </span>
    </Link>
  );
}

function TaskCard({ label, value, hint, href, tone, testId }: { label: string; value: number | string; hint: string; href: string; tone: "amber" | "orange" | "blue" | "violet" | "plain"; testId: string }) {
  const zero = value === 0;
  return (
    <Link href={href} className="admin-stat" data-tone={zero ? "plain" : tone} data-testid={testId}>
      <span className="admin-stat-label">{label}</span>
      <span className="admin-stat-value" data-testid={`${testId}-value`}>
        {value}
      </span>
      <span className="admin-stat-sub">{hint}</span>
    </Link>
  );
}

/**
 * The owner's first screen: how today, the week and the month went, what needs doing (payments to check, transfers
 * to confirm, parcels to ship), the catalogue's loose ends, and the newest orders. Computed from the same data as the
 * order list (the site's order log, with the store's live status when a key can read).
 */
export default async function Page({ searchParams }: PageProps<"/yonetim">) {
  await requirePageSession();
  // The list used to live here: an old bookmark with list filters (/yonetim?durum=…) goes on to the list.
  const sp = await searchParams;
  if (LIST_KEYS.some((k) => sp[k] !== undefined)) {
    const q = new URLSearchParams();
    for (const k of LIST_KEYS) {
      const v = sp[k];
      const one = Array.isArray(v) ? v[0] : v;
      if (one) q.set(k, one);
    }
    redirect(q.toString() ? `${ORDERS_PATH}?${q}` : ORDERS_PATH);
  }

  const cap = storeCapability();
  const records = await orderRecords();
  const [live, catalog, report] = await Promise.all([
    cap.configured ? liveOrders(records.slice(0, LIVE_LIMIT).map((r) => r.id)) : Promise.resolve(undefined),
    getSellableCatalog(),
    getCatalogReport(),
  ]);
  const rows = toRows(records, live);
  const o = overview(rows);
  const capNow = storeCapability();
  const comingSoon = catalog.filter((p) => !p.wooId && p.comingSoon).length;
  const fromStore = report.source === "store";
  const unbound = report.unmatchedStoreProducts.length;

  return (
    <>
      <AdminHeading title="Özet" sub="Bugün, son 7 ve son 30 gün; yapılacaklar ve son siparişler." />
      <StoreBanner cap={capNow} compact />

      <section aria-labelledby="ozet-ciro" className="mt-6">
        <h2 id="ozet-ciro" className="eyebrow">
          Siparişler ve ciro
        </h2>
        <div className="admin-stats mt-3">
          <PeriodCard label="Bugün" p={o.today} testId="stat-today" />
          <PeriodCard label="Son 7 gün" p={o.week} testId="stat-week" />
          <PeriodCard label="Son 30 gün" p={o.month} testId="stat-month" />
        </div>
        <p className="mt-2 text-xs text-muted">Ciro: hazırlanan, tamamlanan ve ödemesi alınan siparişler (iptal ve iade sayılmaz). Türkiye saatine göre.</p>
      </section>

      <section aria-labelledby="ozet-isler" className="mt-8">
        <h2 id="ozet-isler" className="eyebrow">
          Yapılacaklar
        </h2>
        <div className="admin-stats admin-stats-4 mt-3">
          <TaskCard label="Kargolanacak" value={o.toShip} hint="Hazırlanıyor: paketlenip kargoya verilecek" href={listHref({ durum: "processing" })} tone="blue" testId="stat-to-ship" />
          <TaskCard label="Havale bekleyen" value={o.onHold} hint="Beklemede: para hesaba geçince onaylayın" href={listHref({ durum: "on-hold" })} tone="orange" testId="stat-on-hold" />
          <TaskCard
            label="Kart ödemesi doğrulanmamış"
            value={o.cardUnconfirmed}
            hint={live ? "Mağaza ödemeyi henüz almamış" : "Anahtar olmadan sonuç görünmez"}
            href={listHref({ odeme: "card" })}
            tone="amber"
            testId="stat-card-unconfirmed"
          />
          <TaskCard
            label="Yakında (satışta değil)"
            value={comingSoon}
            hint={fromStore ? `Mağazada bağlı olmayan Maxycell ürünü: ${unbound}` : "Mağaza bağlı değil: bağlantı denetlenemedi"}
            href="/yonetim/fiyat"
            tone="violet"
            testId="stat-catalog"
          />
        </div>
      </section>

      <section aria-labelledby="ozet-son" className="card mt-8 p-4 sm:p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="ozet-son" className="eyebrow">
            Son siparişler
          </h2>
          <Link href={ORDERS_PATH} className="text-sm font-medium text-blue-600 underline-offset-2 hover:underline">
            Tümü →
          </Link>
        </div>
        {o.latest.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Henüz sipariş yok.</p>
        ) : (
          <ul className="admin-latest mt-2" data-testid="latest-orders">
            {o.latest.map((r) => (
              <li key={r.rec.id} data-attention={paymentUnconfirmed(r) ? "payment" : undefined}>
                <Link href={`/yonetim/siparis/${r.rec.id}`} className="admin-latest-row">
                  <span className="min-w-0">
                    <span className="font-semibold">#{r.rec.number}</span> <span className="text-ink-2">{r.rec.customer.name}</span>
                    <span className="block truncate text-xs text-muted">
                      {when(r.rec.createdAt)} · {PAYMENT_LABEL[r.rec.payment]} · {shortLines(r.rec)}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="font-semibold tabular-nums">{formatPrice(r.rec.totals.total)}</span>
                    <span className="flex flex-wrap justify-end gap-1">
                      <StatusBadge status={r.status} />
                      {paymentUnconfirmed(r) && <PaidChip paid={r.paid} />}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
