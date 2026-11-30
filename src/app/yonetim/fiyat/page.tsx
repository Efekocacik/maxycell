import type { Metadata } from "next";
import { requirePageSession } from "@/lib/adminAuth";
import { getCatalogReport, getSellableCatalog } from "@/lib/catalog";
import { allProducts } from "@/data/products";
import { formatPrice } from "@/lib/format";
import { AdminNav } from "@/components/admin/AdminChrome";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Fiyat kontrol" };

/**
 * Per site SKU: the price written in the site's own data (shown only when the store can't be reached), the store's live
 * price (what customers see), whether the SKU is bound to a store product, and stock. Plus the store's Maxycell products
 * that no site SKU claims. Same sources as the token-protected health report (src/lib/catalog.ts).
 */
export default async function Page() {
  const { session, csrf } = await requirePageSession();
  const [live, report] = await Promise.all([getSellableCatalog(), getCatalogReport()]);
  const fromStore = report.source === "store";
  const rows = allProducts.map((p) => {
    const l = live.find((x) => x.sku === p.sku);
    const storePrice = fromStore && l?.wooId ? l.price : undefined;
    return {
      sku: p.sku,
      name: p.name,
      cards: p.cards ?? 1,
      sitePrice: p.price,
      storePrice,
      bound: Boolean(l?.wooId),
      wooId: l?.wooId,
      comingSoon: Boolean(l?.comingSoon),
      inStock: Boolean(l?.inStock),
      maxQuantity: l?.maxQuantity,
      diff: storePrice !== undefined && Math.abs(storePrice - p.price) > 0.009,
    };
  });
  const diffs = rows.filter((r) => r.diff).length;

  return (
    <>
      <AdminNav email={session.email} csrf={csrf} tab="prices" />
      <h1 className="mt-6 text-2xl font-semibold tracking-tight sm:text-3xl">Fiyat kontrol</h1>
      {!fromStore ? (
        <p className="admin-note mt-5" data-tone="warn">
          Mağazaya şu an ulaşılamıyor ya da mağaza bağlı değil: aşağıdaki fiyatlar sitenin kendi kaydından, mağaza karşılaştırması yapılamadı.
        </p>
      ) : (
        <p className="admin-note mt-5">
          Sitede müşteriye her zaman <strong>mağaza fiyatı</strong> gösterilir (en geç 1 dakikada güncellenir). &quot;Site kaydı&quot;, mağazaya ulaşılamadığında kullanılan yedek fiyattır;
          farklı olanlar kırmızı: {diffs} SKU.
        </p>
      )}

      <div className="card mt-5 overflow-x-auto">
        <table className="admin-table" data-testid="price-table">
          <thead>
            <tr>
              <th>SKU</th>
              <th>Ürün</th>
              <th>Site kaydı</th>
              <th>Mağaza</th>
              <th>Bağlı</th>
              <th>Stok</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.sku} data-diff={r.diff}>
                <td className="whitespace-nowrap font-mono text-xs">{r.sku}</td>
                <td>
                  {r.name}
                  {r.cards > 1 && <span className="text-xs text-muted"> · {r.cards} kart</span>}
                </td>
                <td className="whitespace-nowrap">{formatPrice(r.sitePrice)}</td>
                <td className="whitespace-nowrap">{r.storePrice !== undefined ? formatPrice(r.storePrice) : "-"}</td>
                <td className="whitespace-nowrap">
                  {r.bound ? <span className="chip chip-green">#{r.wooId}</span> : r.comingSoon ? <span className="chip chip-amber">Yakında</span> : <span className="chip">bağlı değil</span>}
                </td>
                <td className="whitespace-nowrap">{!r.bound ? "-" : r.inStock ? (r.maxQuantity ? `var (${r.maxQuantity})` : "var") : <span className="text-red">yok</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="card mt-5 p-5">
        <h2 className="eyebrow">Mağazada olup sitede bağlı olmayan Maxycell ürünleri</h2>
        {report.unmatchedStoreProducts.length === 0 ? (
          <p className="mt-2 text-sm text-muted">{fromStore ? "Yok: mağazadaki her Maxycell ürünü bir site SKU'suna bağlı." : "Mağaza bağlı değil."}</p>
        ) : (
          <ul className="mt-2 grid gap-1 text-sm">
            {report.unmatchedStoreProducts.map((u) => (
              <li key={u.id}>
                <span className="font-mono text-xs">#{u.id}</span> {u.sku || "(SKU yok)"} · {u.name} {u.inStock ? "" : "· stokta yok"}
              </li>
            ))}
          </ul>
        )}
        {report.storeSkuIssues.length > 0 && (
          <>
            <h3 className="eyebrow mt-5">KD-MAXY SKU&apos;su olup bağlanamayanlar</h3>
            <ul className="mt-2 grid gap-1 text-sm">
              {report.storeSkuIssues.map((i) => (
                <li key={`${i.id}-${i.sku}`}>
                  <span className="font-mono text-xs">#{i.id}</span> {i.storeSku} → {i.sku}: {i.reason}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="card mt-5 p-5" data-testid="sentos-slot">
        <h2 className="eyebrow">Sentos</h2>
        <p className="mt-2 text-sm text-muted">
          Henüz bağlı değil: Sentos API bilgileri şu an çalışmıyor. Bağlandığında Sentos stok ve fiyatları burada mağaza ile karşılaştırılacak.
        </p>
      </section>
    </>
  );
}
