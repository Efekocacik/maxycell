import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { COD_FEE_NOTE, DISPATCH_LIMIT, DISPATCH_NOTE, SHIPPING_FEE_NOTE } from "@/lib/shipping";
import { RETURNS_PATH } from "@/lib/legalCopy";

export const metadata: Metadata = { title: "Teslimat Bilgileri", description: "Maxycell kargo süresi, kargo ücreti ve kapıda ödeme koşulları." };

export default function Page() {
  return (
    <LegalPage title="Teslimat Bilgileri">
      <section>
        <h2>Kargo süresi</h2>
        <p>{DISPATCH_NOTE} {DISPATCH_LIMIT} Teslimat genellikle kargoya verildikten sonra 1-3 iş günüdür; bölgeye göre değişebilir. Kargo takip kodu e-posta ile gönderilir.</p>
      </section>
      <section>
        <h2>Kargo ücreti</h2>
        <ul>
          <li>{SHIPPING_FEE_NOTE}</li>
          <li>{COD_FEE_NOTE}</li>
        </ul>
      </section>
      <section>
        <h2>Ödeme yöntemleri</h2>
        <ul>
          <li><b>Kapıda nakit / kapıda kart:</b> teslimatta kuryeye ödersiniz.</li>
          <li><b>Kredi / banka kartı:</b> güvenli ödeme sayfasında 3D Secure ile ödenir; sipariş ödeme onayından sonra hazırlanır. Kart seçeneği yalnızca ödeme adımında sunulan siparişlerde kullanılabilir; seçenek görünmüyorsa kapıda ödeme veya havale/EFT ile devam edebilirsiniz.</li>
          <li><b>Havale / EFT:</b> sipariş sonrası e-postayla iletilen banka bilgilerine ödeme yapılır; ödeme onayından sonra kargolanır.</li>
        </ul>
      </section>
      <section>
        <h2>Teslim alırken</h2>
        <p>Paketi kurye huzurunda kontrol edin; hasar varsa tutanak tutturun. Adreste bulunamazsanız kargo firması sizinle iletişime geçer.</p>
      </section>
      <section>
        <h2>İade</h2>
        <p>Cayma hakkı, iade süreci ve Cayma Formu için <Link href={RETURNS_PATH}>İade ve İptal Koşulları</Link> sayfasına bakınız.</p>
      </section>
    </LegalPage>
  );
}
