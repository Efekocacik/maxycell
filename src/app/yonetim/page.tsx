import type { Metadata } from "next";
import Link from "next/link";
import { requirePageSession } from "@/lib/adminAuth";
import { liveOrders, orderRecords } from "@/lib/adminOrders";
import { filterRows, paginate, parseFilters, PAYMENT_FILTERS, PAYMENT_LABEL, prefilter, shortLines, STATUS_LABEL, toRows, totals, type Filters, type Row } from "@/lib/adminView";
import { storeCapability } from "@/lib/wooAdmin";
import { formatPrice } from "@/lib/format";
import { AdminNav, StatusBadge, StoreBanner } from "@/components/admin/AdminChrome";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Siparişler" };

/** Live store data is fetched for at most this many of the newest matching orders (older ones show the logged status). */
const LIVE_LIMIT = 500;

const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(d);
};

function PaidChip({ row }: { row: Row }) {
  if (!row.paid) return null;
  if (row.paid === "paid") return <span className="chip chip-green">Ödeme alındı</span>;
  if (row.paid === "waiting") return <span className="chip chip-amber">Ödeme bekliyor</span>;
  return <span className="chip" title="Kart ödemesi mağazanın sayfasında yapılır; sonuç mağaza anahtarı olmadan görülemez.">Ödeme: bilinmiyor</span>;
}

const query = (f: Filters, page: number) => {
  const p = new URLSearchParams();
  for (const k of ["durum", "odeme", "from", "to", "q"] as const) if (f[k]) p.set(k, f[k]!);
  if (page > 1) p.set("sayfa", String(page));
  const s = p.toString();
  return s ? `/yonetim?${s}` : "/yonetim";
};

export default async function Page({ searchParams }: PageProps<"/yonetim">) {
  const { session, csrf } = await requirePageSession();
  const f = parseFilters(await searchParams);
  const cap = storeCapability();

  const candidates = prefilter(await orderRecords(), f);
  const live = cap.configured ? await liveOrders(candidates.slice(0, LIVE_LIMIT).map((r) => r.id)) : undefined;
  const rows = filterRows(toRows(candidates, live), f);
  const sum = totals(rows);
  const { items, page, pages } = paginate(rows, f.page);
  const capNow = storeCapability();
  const statuses = [...new Set([...Object.keys(STATUS_LABEL), ...rows.map((r) => r.status)])];

  return (
    <>
      <AdminNav email={session.email} csrf={csrf} tab="orders" />
      <h1 className="mt-6 text-2xl font-semibold tracking-tight sm:text-3xl">Siparişler</h1>
      <StoreBanner cap={capNow} />

      <form method="get" action="/yonetim" className="card mt-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6" role="search">
        <label className="grid gap-1 text-xs font-medium text-muted lg:col-span-2">
          Ara (no, ad, telefon)
          <input className="input" name="q" defaultValue={f.q ?? ""} placeholder="ör. 41250, Ayşe, 0532…" />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted">
          Durum
          <select className="input" name="durum" defaultValue={f.durum ?? ""}>
            <option value="">Hepsi</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s] ?? s}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted">
          Ödeme
          <select className="input" name="odeme" defaultValue={f.odeme ?? ""}>
            <option value="">Hepsi</option>
            {PAYMENT_FILTERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted">
          Başlangıç
          <input className="input" type="date" name="from" defaultValue={f.from ?? ""} />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted">
          Bitiş
          <input className="input" type="date" name="to" defaultValue={f.to ?? ""} />
        </label>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-6">
          <button className="btn btn-night" type="submit">
            Filtrele
          </button>
          <Link className="btn btn-ghost" href="/yonetim">
            Temizle
          </Link>
        </div>
      </form>

      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm" data-testid="totals">
        <span>
          <strong>{sum.count}</strong> sipariş
        </span>
        <span>
          Ciro (hazırlanan, tamamlanan, ödenen): <strong>{formatPrice(sum.revenue)}</strong> · {sum.revenueOrders} sipariş
        </span>
        {!live && <span className="text-muted">Durumlar sipariş anındaki kayıttan.</span>}
      </div>

      {items.length === 0 ? (
        <p className="admin-note mt-6">Bu filtreyle sipariş yok.</p>
      ) : (
        <>
          {/* Phones: one card per order. */}
          <ul className="mt-4 grid gap-3 md:hidden">
            {items.map((r) => (
              <li key={r.rec.id} className="card p-4">
                <Link href={`/yonetim/siparis/${r.rec.id}`} className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold">#{r.rec.number}</span>
                  <span className="font-semibold">{formatPrice(r.rec.totals.total)}</span>
                </Link>
                <p className="mt-1 text-sm">{r.rec.customer.name}</p>
                <p className="text-xs text-muted">{when(r.rec.createdAt)} · {PAYMENT_LABEL[r.rec.payment]}</p>
                <p className="mt-1 text-sm text-ink-2">{shortLines(r.rec)}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <StatusBadge status={r.status} />
                  <PaidChip row={r} />
                </div>
              </li>
            ))}
          </ul>
          {/* Wider screens: a table. */}
          <div className="card mt-4 hidden overflow-x-auto md:block">
            <table className="admin-table" data-testid="orders-table">
              <thead>
                <tr>
                  <th>No</th>
                  <th>Tarih</th>
                  <th>Müşteri</th>
                  <th>Ürünler</th>
                  <th>Tutar</th>
                  <th>Ödeme</th>
                  <th>Durum</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r.rec.id}>
                    <td>
                      <Link className="font-semibold text-blue-600 underline-offset-2 hover:underline" href={`/yonetim/siparis/${r.rec.id}`}>
                        #{r.rec.number}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap">{when(r.rec.createdAt)}</td>
                    <td>
                      {r.rec.customer.name}
                      <div className="text-xs text-muted">{r.rec.customer.phone}</div>
                    </td>
                    <td className="max-w-64">{shortLines(r.rec)}</td>
                    <td className="whitespace-nowrap font-semibold">{formatPrice(r.rec.totals.total)}</td>
                    <td className="whitespace-nowrap">
                      {PAYMENT_LABEL[r.rec.payment]}
                      <div className="mt-1">
                        <PaidChip row={r} />
                      </div>
                    </td>
                    <td>
                      <StatusBadge status={r.status} />
                      {r.from === "log" && <div className="mt-1 text-xs text-muted">kayıttan</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {pages > 1 && (
        <nav aria-label="Sayfalar" className="mt-5 flex items-center justify-between text-sm">
          {page > 1 ? (
            <Link className="btn btn-ghost" href={query(f, page - 1)}>
              ← Önceki
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted">
            Sayfa {page} / {pages}
          </span>
          {page < pages ? (
            <Link className="btn btn-ghost" href={query(f, page + 1)}>
              Sonraki →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
      <p className="mt-6 text-xs text-muted">
        Sitenin sipariş kayıtları en çok 365 gün saklanır (KVKK). Sentos da aynı siparişlerin durumunu değiştirebilir: bir işlemden önce güncel durumu kontrol edin.
      </p>
    </>
  );
}
