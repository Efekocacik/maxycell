import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePageSession } from "@/lib/adminAuth";
import { findOrderRecord } from "@/lib/adminOrders";
import { allowedActions, CARRIERS, paymentFromGateway } from "@/lib/adminActions";
import { cardPaid, PAYMENT_LABEL, storeAdminLinks } from "@/lib/adminView";
import { storeCapability, storeRead } from "@/lib/wooAdmin";
import { formatPrice } from "@/lib/format";
import { env } from "@/lib/env";
import { AdminNav, StatusBadge, StoreBanner } from "@/components/admin/AdminChrome";
import { ActionPanel } from "@/components/admin/ActionPanel";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sipariş" };

/** ISO with a zone, or a WooCommerce *_gmt value (UTC without a suffix). */
const utc = (iso: string) => (iso.endsWith("Z") || /[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
const when = (iso: string) => {
  const d = new Date(utc(iso));
  return Number.isNaN(d.getTime()) ? iso : new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(d);
};

/** Store notes are HTML-ish text; shown as plain text only. */
const plain = (s: string) => s.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

export default async function Page({ params }: PageProps<"/yonetim/siparis/[id]">) {
  const { session, csrf } = await requirePageSession();
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) notFound();
  const rec = await findOrderRecord(id);
  if (!rec) notFound();

  const live = /^\d+$/.test(id) ? await storeRead((c) => c.getOrder(id)) : undefined;
  const notes = live ? ((await storeRead((c) => c.listNotes(id))) ?? []) : [];
  const cap = storeCapability();
  const status = live?.status ?? rec.status;
  const payment = live ? paymentFromGateway(live.payment_method, rec.payment) : rec.payment;
  const paid = cardPaid(rec, live ?? undefined);
  const actions = live && cap.write ? allowedActions(status, payment) : [];
  const links = storeAdminLinks(env.wooUrl, rec.id);

  const timeline = [
    { at: rec.createdAt, text: `Sipariş sitede verildi (${PAYMENT_LABEL[rec.payment]}, durum: ${rec.status}).`, kind: "site" as const },
    // Only the UTC (*_gmt) time is comparable with the site's own record; a note without one is placed by its local time.
    ...notes.map((n) => ({ at: n.date_created_gmt ?? n.date_created, text: plain(n.note), kind: n.customer_note ? ("customer" as const) : ("store" as const) })),
  ].sort((a, b) => Date.parse(utc(a.at)) - Date.parse(utc(b.at)));

  return (
    <>
      <AdminNav email={session.email} csrf={csrf} tab="orders" />
      <p className="mt-6 text-sm">
        <Link href="/yonetim" className="text-muted hover:text-ink">
          ← Siparişler
        </Link>
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Sipariş #{rec.number}</h1>
        <StatusBadge status={status} />
        {paid === "paid" && <span className="chip chip-green">Ödeme alındı</span>}
        {paid === "waiting" && <span className="chip chip-amber">Ödeme bekliyor</span>}
        {paid === "unknown" && <span className="chip">Ödeme: bilinmiyor</span>}
      </div>
      <p className="mt-1 text-sm text-muted">
        {when(rec.createdAt)} · {PAYMENT_LABEL[rec.payment]}
        {!live && " · durum sipariş anındaki kayıttan"}
      </p>
      <StoreBanner cap={cap} />

      <div className="mt-6 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section className="card p-5">
          <h2 className="eyebrow">Ürünler</h2>
          <table className="admin-table mt-2">
            <thead>
              <tr>
                <th>Ürün</th>
                <th>Adet</th>
                <th>Birim</th>
                <th>Tutar</th>
              </tr>
            </thead>
            <tbody>
              {rec.lines.map((l) => (
                <tr key={l.sku}>
                  <td>
                    {l.name}
                    <div className="text-xs text-muted">
                      {l.sku} · {l.cards} kart{l.pieces ? ` · ${l.pieces} adet pil` : ""}
                    </div>
                  </td>
                  <td>{l.qty}</td>
                  <td className="whitespace-nowrap">{formatPrice(l.unitPrice)}</td>
                  <td className="whitespace-nowrap">{formatPrice(l.unitPrice * l.qty)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="mt-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted">Ürünler</dt>
            <dd>{formatPrice(rec.totals.items)}</dd>
            <dt className="text-muted">Kargo</dt>
            <dd>{formatPrice(rec.totals.shipping)}</dd>
            {rec.totals.fees > 0 && (
              <>
                <dt className="text-muted">Hizmet bedeli</dt>
                <dd>{formatPrice(rec.totals.fees)}</dd>
              </>
            )}
            <dt className="font-semibold">Toplam</dt>
            <dd className="font-semibold">{formatPrice(rec.totals.total)}</dd>
            {live?.total && Math.abs(Number(live.total) - rec.totals.total) > 0.01 && (
              <>
                <dt className="text-red">Mağazadaki toplam</dt>
                <dd className="text-red">{formatPrice(Number(live.total))}</dd>
              </>
            )}
          </dl>
        </section>

        <section className="card p-5 text-sm">
          <h2 className="eyebrow">Müşteri ve adres</h2>
          <p className="mt-2 font-semibold">{rec.customer.name}</p>
          <p>
            <a className="underline-offset-2 hover:underline" href={`tel:${rec.customer.phone}`}>
              {rec.customer.phone}
            </a>
          </p>
          <p className="break-all">{rec.customer.email}</p>
          <p className="mt-3">{rec.address.line1}</p>
          <p>
            {rec.address.district} / {rec.address.city} {rec.address.postcode ?? ""}
          </p>
          {rec.address.note && (
            <p className="admin-note mt-3">
              <strong>Not:</strong> {rec.address.note}
            </p>
          )}
          {live && (
            <>
              <h2 className="eyebrow mt-5">Mağazada</h2>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                <dt className="text-muted">Ödeme yöntemi</dt>
                <dd>{live.payment_method_title || live.payment_method || "-"}</dd>
                <dt className="text-muted">Ödeme tarihi</dt>
                <dd>{live.date_paid_gmt ? when(live.date_paid_gmt) : live.date_paid ? "var" : "ödenmedi / bilinmiyor"}</dd>
                <dt className="text-muted">İşlem no</dt>
                <dd>{live.transaction_id ? "var" : "yok"}</dd>
                <dt className="text-muted">Kargo</dt>
                <dd>{(live.shipping_lines ?? []).map((s) => `${s.method_title ?? ""} ${s.total ? formatPrice(Number(s.total)) : ""}`.trim()).join(", ") || "-"}</dd>
                <dt className="text-muted">Mağaza notları</dt>
                <dd>{notes.length}</dd>
              </dl>
            </>
          )}
          {links && (
            <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1">
              <a className="text-blue-600 underline underline-offset-2" href={links.classic} target="_blank" rel="noopener noreferrer">
                teknokalite&apos;de aç
              </a>
              <a className="text-muted underline underline-offset-2" href={links.hpos} target="_blank" rel="noopener noreferrer" title="Mağaza yeni sipariş ekranını (HPOS) kullanıyorsa">
                (yeni sipariş ekranı)
              </a>
            </p>
          )}
        </section>
      </div>

      {actions.length > 0 && (
        <ActionPanel orderId={rec.id} status={status} actions={actions} carriers={CARRIERS.map(({ id, label }) => ({ id, label }))} csrf={csrf} />
      )}

      <section className="card mt-5 p-5">
        <h2 className="eyebrow">Geçmiş</h2>
        <ol className="mt-3 grid gap-3 text-sm">
          {timeline.map((t, i) => (
            <li key={i} className="grid gap-0.5 border-l-2 border-line pl-3">
              <span className="text-xs text-muted">
                {when(t.at)} · {t.kind === "site" ? "site" : t.kind === "customer" ? "müşteriye gönderilen not" : "mağaza notu"}
              </span>
              <span>{t.text}</span>
            </li>
          ))}
        </ol>
        {!live && <p className="mt-3 text-xs text-muted">Mağaza notları ve sonraki adımlar mağaza anahtarıyla görünür.</p>}
      </section>
    </>
  );
}
