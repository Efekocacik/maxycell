import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Package, Truck } from "lucide-react";
import { ClearCartOnConfirm, OrderMark } from "@/components/OrderMark";
import { getOrder, type OrderView } from "@/lib/orders";
import { readOrderCookie } from "@/lib/orderCookie";
import { formatPrice } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/shipping";
import { bankDetails } from "@/lib/bank";
import { CONTRACT_PATH, CONTRACT_TITLE, RETURNS_PATH } from "@/lib/legalCopy";
import { sellerLine } from "@/data/company";
import { Reveal } from "@/components/Reveal";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sipariş Alındı", robots: { index: false, follow: false } };

/** ?odeme= values the payment callbacks redirect with. */
const RETURN_STATES = ["basarili", "beklemede", "inceleniyor", "test"];

/**
 * What the buyer is told:
 *  - paid        order taken (card paid, or cash/transfer chosen)
 *  - waiting     card charged at iyzico, our store update is still catching up (do not pay again)
 *  - review      card charged, held for a payment check (do not pay again)
 *  - test        a TEST payment (sandbox keys): nothing real happened, nothing ships
 *  - unconfirmed card order whose payment was not confirmed (yet)
 *  - failed      the card payment was refused
 *  - cancelled   the order was cancelled
 */
type View = "paid" | "waiting" | "review" | "test" | "unconfirmed" | "failed" | "cancelled";

const COPY: Record<View, { title: string; text: string }> = {
  paid: { title: "Siparişiniz alındı", text: "" },
  waiting: { title: "Ödemeniz alındı", text: "Ödemeniz alındı, siparişiniz işleniyor. Tekrar ödeme yapmayın; sipariş durumu kısa süre içinde güncellenir." },
  review: { title: "Ödemeniz inceleniyor", text: "Ödemeniz bankanızdan alındı ve kontrol ediliyor. Sonuç siparişinize yansıyınca size ulaşırız. Tekrar ödeme yapmayın." },
  test: { title: "Test ödemesi alındı", text: "Bu sipariş test ortamında verildi: gerçek tahsilat yapılmadı ve sipariş gönderilmeyecek." },
  unconfirmed: { title: "Ödeme doğrulanmadı", text: "Kart ödemeniz henüz doğrulanamadı. Ödemeyi tamamladıysanız tekrar ödeme yapmayın; birkaç dakika içinde otomatik kontrol edilir. Tamamlamadıysanız ödeme adımına dönüp tekrar deneyebilir ya da kapıda ödemeyi seçebilirsiniz." },
  failed: { title: "Ödeme tamamlanmadı", text: "Kart ödemesi tamamlanmadı ve kartınızdan tahsilat yapılmadı. Ödeme adımına dönüp başka bir kartla deneyebilir ya da kapıda ödemeyi seçebilirsiniz." },
  cancelled: { title: "Sipariş iptal edildi", text: "Bu sipariş iptal edildi. Bir sorunuz varsa bize ulaşın." },
};

const viewOf = (order: { payment: string; status: string; sandbox?: boolean; paymentRef?: string }, odeme?: string): View => {
  if (order.payment !== "card") return order.status === "cancelled" ? "cancelled" : "paid";
  if (order.sandbox || (order.paymentRef ?? "").startsWith("TEST-")) return "test";
  switch (order.status) {
    case "pending":
      // Back from iyzico after paying while the store has not caught up yet: the buyer was charged.
      return odeme === "beklemede" || odeme === "basarili" ? "waiting" : "unconfirmed";
    case "on-hold":
      return "review";
    case "failed":
      return "failed";
    case "cancelled":
      return odeme === "beklemede" || odeme === "inceleniyor" ? "review" : "cancelled";
    default:
      return "paid";
  }
};

/** Opened without the receipt cookie right after paying (other browser, cleared cookies): confirm without showing any order data. */
function ReturnedWithoutReceipt({ odeme }: { odeme: string }) {
  const test = odeme === "test";
  return (
    <div className="container-x py-14">
      <Reveal className="mx-auto max-w-2xl">
        <div className="card relative overflow-hidden p-8 text-center sm:p-12" data-testid="order-confirmation">
          <ClearCartOnConfirm />
          <OrderMark ok />
          <h1 className="mt-6 text-4xl font-medium tracking-tight sm:text-5xl">{test ? "Test ödemesi alındı" : "Ödemeniz alındı"}</h1>
          <p className="mt-3 text-muted">
            {test
              ? "Bu sipariş test ortamında verildi: gerçek tahsilat yapılmadı ve sipariş gönderilmeyecek."
              : "Sipariş ayrıntıları bu tarayıcıda gösterilemiyor. Ödemeniz tamamlandıysa siparişiniz kaydedilmiştir; onay e-postanızı kontrol edin ve tekrar ödeme yapmayın. Ulaşamazsanız bize yazın, sipariş numaranızla yardımcı olalım."}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/urunler" className="btn btn-primary">Alışverişe devam</Link>
            <Link href="/iletisim" className="btn btn-ghost">Yardım al</Link>
          </div>
        </div>
      </Reveal>
    </div>
  );
}

export default async function OrderPage({ params, searchParams }: PageProps<"/siparis/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const odeme = typeof sp.odeme === "string" && RETURN_STATES.includes(sp.odeme) ? sp.odeme : undefined;
  // Order ids are guessable: only the browser that placed the order (signed cookie) may open its page.
  const mine = await readOrderCookie(id);
  if (!mine) {
    if (odeme) return <ReturnedWithoutReceipt odeme={odeme} />;
    notFound();
  }
  // The backend knows the latest status (paid, shipped…); fall back to the receipt when it can't be reached.
  const order: OrderView = (await getOrder(id)) ?? mine;
  const view = viewOf({ payment: order.payment, status: order.status, sandbox: order.sandbox, paymentRef: order.paymentRef }, odeme);
  const copy = COPY[view];
  const method = PAYMENT_METHODS.find((m) => m.id === order.payment);
  const unpaid = view === "unconfirmed" || view === "failed" || view === "cancelled";
  const takenOrder = view === "paid";
  const bank = order.payment === "bacs" ? bankDetails() : undefined;
  const vatIncluded = order.vatIncluded;

  return (
    <div className="container-x py-14">
      <Reveal className="mx-auto max-w-2xl">
        <div className="card relative overflow-hidden p-8 text-center sm:p-12" data-testid="order-confirmation">
          {!unpaid && <ClearCartOnConfirm />}
          <OrderMark ok={!unpaid} />
          <p className="label-mono mt-6">Sipariş no · {order.number}</p>
          <h1 className="mt-3 text-4xl font-medium tracking-tight sm:text-5xl">{copy.title}</h1>
          {view === "test" && <p className="mt-3 inline-block rounded-full bg-blue-soft px-3 py-1 text-xs font-semibold text-blue-glow">TEST ÖDEMESİ · gerçek tahsilat yapılmadı</p>}
          <p className="mt-3 text-muted">
            {takenOrder ? (
              <>
                Teşekkürler{order.customer.firstName ? `, ${order.customer.firstName}` : ""}. Siparişiniz kaydedildi.
                {order.source !== "local" && (
                  <> Sipariş onay e-postası mağaza sistemimiz tarafından {order.customer.email ? <b className="text-ink">{order.customer.email}</b> : "e-posta adresinize"} gönderilir; birkaç dakika içinde ulaşmazsa spam klasörünüzü kontrol edin ya da bize ulaşın.</>
                )}
              </>
            ) : (
              copy.text
            )}
          </p>

          <div className="mt-8 grid gap-3 text-left sm:grid-cols-2">
            <div className="rounded-2xl bg-surface-2 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold"><Package size={16} className="text-blue-glow" /> Ödeme</p>
              <p className="mt-1 text-sm text-muted">{order.payment === "cod" && order.source !== "local" ? "Kapıda ödeme" : (method?.title ?? order.payment)}</p>
              {order.payment === "bacs" &&
                (bank ? (
                  <dl className="mt-2 space-y-1 text-xs text-muted" data-testid="bank-details">
                    <div><dt className="inline font-semibold text-ink">IBAN: </dt><dd className="inline font-mono">{bank.iban}</dd></div>
                    {bank.holder && <div><dt className="inline font-semibold text-ink">Hesap sahibi: </dt><dd className="inline">{bank.holder}</dd></div>}
                    {bank.bank && <div><dt className="inline font-semibold text-ink">Banka: </dt><dd className="inline">{bank.bank}</dd></div>}
                    <div><dt className="inline font-semibold text-ink">Açıklama: </dt><dd className="inline">Sipariş no {order.number}</dd></div>
                    <p>Ödeme sonrası kargoya verilir.</p>
                  </dl>
                ) : (
                  <p className="mt-1 text-xs text-muted">Banka bilgileri bize ulaşınca iletilecektir; sipariş numaranızı belirtmeniz yeterli. Ödeme sonrası kargoya verilir.</p>
                ))}
              {order.payment === "card" && (
                <p className="mt-1 text-xs text-muted">
                  {view === "paid" && `${formatPrice(order.total)} kartınızdan tahsil edildi.`}
                  {view === "waiting" && "Ödemeniz alındı; sipariş kaydınız güncelleniyor."}
                  {view === "review" && "Ödemeniz alındı; kontrol ediliyor."}
                  {view === "test" && "Test ödemesi: tahsilat yok."}
                  {view === "unconfirmed" && "Ödeme doğrulanmadı."}
                  {view === "failed" && "Ödeme başarısız oldu."}
                  {view === "cancelled" && "Sipariş iptal edildi."}
                </p>
              )}
              {(order.payment === "cod" || order.payment === "cod_card") && <p className="mt-1 text-xs text-muted">Teslimatta {formatPrice(order.total)} tutarını kuryeye ödeyin.</p>}
            </div>
            <div className="rounded-2xl bg-surface-2 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold"><Truck size={16} className="text-blue-glow" /> Teslimat</p>
              <p className="mt-1 text-sm text-muted">{order.address.line1 ? `${order.address.line1}, ${order.address.district} / ${order.address.city}` : "Kayıtlı adresinize"}</p>
              <p className="mt-1 text-xs text-muted">Kargoya verildikten sonra genellikle 1–3 iş günü</p>
            </div>
          </div>

          <ul className="mt-6 divide-y divide-line text-left">
            {order.lines.map((l) => (
              <li key={l.sku} className="flex justify-between py-3 text-sm">
                <span>{l.quantity} × {l.name}</span>
                <span className="font-semibold tabular-nums">{formatPrice(l.unitPrice * l.quantity)}</span>
              </li>
            ))}
            {order.shipping !== undefined && (
              <li className="flex justify-between py-3 text-sm"><span>Kargo</span><span className="font-semibold tabular-nums">{order.shipping === 0 ? "Ücretsiz" : formatPrice(order.shipping)}</span></li>
            )}
            {order.fees !== undefined && order.fees > 0 && (
              <li className="flex justify-between py-3 text-sm"><span>Kapıda ödeme hizmet bedeli</span><span className="font-semibold tabular-nums">{formatPrice(order.fees)}</span></li>
            )}
            <li className="flex justify-between py-3 text-base"><span className="font-semibold">Toplam{vatIncluded ? " (KDV dahil)" : ""}</span><span className="font-bold">{formatPrice(order.total)}</span></li>
          </ul>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            {unpaid && view !== "cancelled" ? <Link href="/odeme" className="btn btn-primary">Ödemeye dön</Link> : <Link href="/urunler" className="btn btn-primary">Alışverişe devam</Link>}
            <Link href="/iletisim" className="btn btn-ghost">Yardım al</Link>
          </div>
          <p className="mt-6 text-xs text-muted">
            <Link href={CONTRACT_PATH} className="underline underline-offset-2 hover:text-ink">{CONTRACT_TITLE}</Link>
            {" · "}
            <Link href={RETURNS_PATH} className="underline underline-offset-2 hover:text-ink">İade ve İptal</Link>
          </p>
          {sellerLine && <p className="mt-2 text-[11px] text-muted">Satıcı: {sellerLine}</p>}
          <p className="mt-2 text-[11px] text-muted font-mono">{new Date(order.createdAt).toLocaleString("tr-TR")}</p>
        </div>
      </Reveal>
    </div>
  );
}
