import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Package, Truck } from "lucide-react";
import { ClearCartOnConfirm, OrderMark } from "@/components/OrderMark";
import { getOrder } from "@/lib/orders";
import { readOrderCookie } from "@/lib/orderCookie";
import { formatPrice } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/shipping";
import { Reveal } from "@/components/Reveal";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sipariş Alındı", robots: { index: false } };

export default async function OrderPage({ params }: PageProps<"/siparis/[id]">) {
  const { id } = await params;
  // Order ids are guessable: only the browser that placed the order (signed cookie) may open its page.
  const mine = await readOrderCookie(id);
  if (!mine) notFound();
  // The backend knows the latest status (paid, shipped…); fall back to the receipt when it can't be reached.
  const order = (await getOrder(id)) ?? mine;
  const method = PAYMENT_METHODS.find((m) => m.id === order.payment);
  const unpaidCard = order.payment === "card" && (order.status === "pending" || order.status === "failed");
  const testPayment = order.payment === "card" && (order.paymentRef ?? "").startsWith("TEST-");

  return (
    <div className="container-x py-14">
      <Reveal className="mx-auto max-w-2xl">
        <div className="card relative overflow-hidden p-8 text-center sm:p-12" data-testid="order-confirmation">
          {!unpaidCard && <ClearCartOnConfirm />}
          <OrderMark ok={!unpaidCard} />
          <p className="label-mono mt-6">Sipariş no · {order.number}</p>
          <h1 className="mt-3 text-4xl font-medium tracking-tight sm:text-5xl">{unpaidCard ? "Ödeme tamamlanmadı" : "Siparişiniz alındı"}</h1>
          {testPayment && <p className="mt-3 inline-block rounded-full bg-blue-soft px-3 py-1 text-xs font-semibold text-blue-glow">TEST ÖDEMESİ · gerçek tahsilat yapılmadı</p>}
          <p className="mt-3 text-muted">
            {unpaidCard
              ? "Kart ödemesi doğrulanmadı; tahsilat yapılmadı. Ödeme adımına dönüp tekrar deneyebilir ya da kapıda ödemeyi seçebilirsiniz."
              : <>Teşekkürler{order.customer.firstName ? `, ${order.customer.firstName}` : ""}. Sipariş onayı {order.customer.email ? <b className="text-ink">{order.customer.email}</b> : "e-postanıza"} gönderildi.</>}
          </p>

          <div className="mt-8 grid gap-3 text-left sm:grid-cols-2">
            <div className="rounded-2xl bg-surface-2 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold"><Package size={16} className="text-blue-glow" /> Ödeme</p>
              <p className="mt-1 text-sm text-muted">{method?.title ?? order.payment}</p>
              {order.payment === "bacs" && <p className="mt-1 text-xs text-muted">Banka bilgileri e-posta ile iletilecektir. Ödeme sonrası kargoya verilir.</p>}
              {order.payment === "card" && <p className="mt-1 text-xs text-muted">{order.status === "failed" ? "Ödeme başarısız oldu." : order.status === "pending" ? "Ödeme bekleniyor." : `${formatPrice(order.total)} kartınızdan tahsil edildi.`}</p>}
              {(order.payment === "cod" || order.payment === "cod_card") && <p className="mt-1 text-xs text-muted">Teslimatta {formatPrice(order.total)} tutarını kuryeye ödeyin.</p>}
            </div>
            <div className="rounded-2xl bg-surface-2 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold"><Truck size={16} className="text-blue-glow" /> Teslimat</p>
              <p className="mt-1 text-sm text-muted">{order.address.line1 ? `${order.address.line1}, ${order.address.district} / ${order.address.city}` : "Kayıtlı adresinize"}</p>
              <p className="mt-1 text-xs text-muted">Tahmini 1–3 iş günü</p>
            </div>
          </div>

          <ul className="mt-6 divide-y divide-line text-left">
            {order.lines.map((l) => (
              <li key={l.sku} className="flex justify-between py-3 text-sm">
                <span>{l.quantity} × {l.name}</span>
                <span className="font-semibold tabular-nums">{formatPrice(l.unitPrice * l.quantity)}</span>
              </li>
            ))}
            <li className="flex justify-between py-3 text-base"><span className="font-semibold">Toplam</span><span className="font-bold">{formatPrice(order.total)}</span></li>
          </ul>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            {unpaidCard ? <Link href="/odeme" className="btn btn-primary">Ödemeye dön</Link> : <Link href="/urunler" className="btn btn-primary">Alışverişe devam</Link>}
            <Link href="/iletisim" className="btn btn-ghost">Yardım al</Link>
          </div>
          <p className="mt-4 text-[11px] text-muted font-mono">kaynak: {order.source === "woocommerce" ? "WooCommerce" : order.source === "store-api" ? "Mağaza (Store API)" : "yerel kayıt"} · {new Date(order.createdAt).toLocaleString("tr-TR")}</p>
        </div>
      </Reveal>
    </div>
  );
}
