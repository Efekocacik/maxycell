import Link from "next/link";

/** notFound() from a signed-in owner page (e.g. an order id that is not in the log): shown inside the panel. */
export default function NotFound() {
  return (
    <div className="card mx-auto mt-10 max-w-md p-6 text-center">
      <p className="label-mono">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Bulunamadı</h1>
      <p className="mt-2 text-sm text-muted">Bu sipariş sitenin kayıtlarında yok ya da adres yanlış.</p>
      <Link href="/yonetim/siparisler" className="btn btn-night mt-6">
        Siparişlere dön
      </Link>
    </div>
  );
}
