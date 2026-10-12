import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { company } from "@/data/company";

export const metadata: Metadata = { title: "İade ve İptal Koşulları", description: "Maxycell sipariş iptali, 14 gün cayma hakkı ve iade süreci." };

export default function Page() {
  return (
    <LegalPage title="İade ve İptal Koşulları" updated="13 Ekim 2026">
      <section>
        <h2>Sipariş iptali</h2>
        <p>Kargoya verilmemiş siparişler, {company.email} adresine yazarak veya telefonla ücretsiz iptal edilir. Kartla ödenmiş siparişlerde bedel, iptalden itibaren 14 gün içinde aynı karta iade edilir; bankanızın yansıtma süresi ayrıca geçerlidir.</p>
      </section>
      <section>
        <h2>14 gün cayma hakkı</h2>
        <ul>
          <li>Teslimden itibaren 14 gün içinde gerekçe göstermeden iade edebilirsiniz.</li>
          <li>Ürün kullanılmamış ve ambalajı (çocuk güvenlikli blister dahil) açılmamış olmalıdır.</li>
          <li>İade kargosu için anlaşmalı kargo firmasının kodu e-posta ile iletilir.</li>
          <li>Ürün tarafımıza ulaştıktan sonra bedel 14 gün içinde ödeme yönteminize iade edilir.</li>
        </ul>
      </section>
      <section>
        <h2>İade edilemeyen durumlar</h2>
        <p>Hijyen ve güvenlik nedeniyle ambalajı açılmış, blisteri kesilmiş veya kullanılmış piller iade alınmaz. Ürün ayıplı ise bu istisna uygulanmaz.</p>
      </section>
      <section>
        <h2>Hasarlı veya hatalı ürün</h2>
        <p>Teslimat sırasında paket hasarlıysa tutanak tutturup teslim almayın ve bize bildirin. Hatalı veya ayıplı üründe ücretsiz değişim, bedel iadesi veya indirim haklarınız saklıdır.</p>
      </section>
    </LegalPage>
  );
}
