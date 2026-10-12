import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { FREE_SHIPPING_THRESHOLD, SHIPPING_FEE, COD_FEE } from "@/lib/shipping";
import { formatPrice } from "@/lib/format";

export const metadata: Metadata = { title: "Teslimat Bilgileri", description: "Maxycell kargo süresi, kargo ücreti ve kapıda ödeme koşulları." };

export default function Page() {
  return (
    <LegalPage title="Teslimat Bilgileri" updated="13 Ekim 2026">
      <section>
        <h2>Kargo süresi</h2>
        <p>Saat 15:00&apos;e kadar onaylanan siparişler aynı gün, sonrası ertesi iş günü kargoya verilir. Teslimat genellikle 1-3 iş günüdür; bölgeye göre değişebilir. Kargo takip kodu e-posta ile gönderilir.</p>
      </section>
      <section>
        <h2>Kargo ücreti</h2>
        <ul>
          <li>{FREE_SHIPPING_THRESHOLD > 0 ? `${formatPrice(FREE_SHIPPING_THRESHOLD)} ve üzeri siparişlerde kargo ücretsizdir; altındaki siparişlerde ${formatPrice(SHIPPING_FEE)}.` : `Kargo ücreti teslimat adresine göre ödeme adımında gösterilir (başlangıç ${formatPrice(SHIPPING_FEE)}).`}</li>
          <li>{COD_FEE > 0 ? `Kapıda ödemede ${formatPrice(COD_FEE)} kurye hizmet bedeli eklenir.` : "Kapıda ödemede ek hizmet bedeli alınmaz."}</li>
        </ul>
      </section>
      <section>
        <h2>Ödeme yöntemleri</h2>
        <ul>
          <li><b>Kapıda nakit / kapıda kart:</b> teslimatta kuryeye ödersiniz.</li>
          <li><b>Kredi / banka kartı:</b> 3D Secure ile güvenli ödeme sayfasında ödenir; sipariş ödeme onayından sonra hazırlanır.</li>
          <li><b>Havale / EFT:</b> sipariş sonrası e-postayla iletilen banka bilgilerine ödeme yapılır; ödeme onayından sonra kargolanır.</li>
        </ul>
      </section>
      <section>
        <h2>Teslim alırken</h2>
        <p>Paketi kurye huzurunda kontrol edin; hasar varsa tutanak tutturun. Adreste bulunamazsanız kargo firması sizinle iletişime geçer.</p>
      </section>
    </LegalPage>
  );
}
