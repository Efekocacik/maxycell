import Link from "next/link";
import { LockKeyhole } from "lucide-react";

export const metadata = { title: "Sipariş bulunamadı", robots: { index: false } };

/** Shown for unknown ids and for orders this browser did not place; the two look identical on purpose. */
export default function OrderNotFound() {
  return (
    <div className="container-x py-24">
      <div className="card mx-auto max-w-xl p-8 text-center sm:p-12">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-surface-2 text-ink-2"><LockKeyhole size={20} /></span>
        <h1 className="mt-5 text-3xl font-medium tracking-tight">Bu sipariş burada açılamıyor</h1>
        <p className="mt-3 text-muted">
          Gizliliğiniz için sipariş özeti yalnızca siparişi verdiğiniz tarayıcıda görünür. Başka bir cihazdaysanız ya da çerezleri sildiyseniz sipariş numaranızla bize ulaşın.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/iletisim" className="btn btn-primary">Destek al</Link>
          <Link href="/urunler" className="btn btn-ghost">Alışverişe dön</Link>
        </div>
      </div>
    </div>
  );
}
