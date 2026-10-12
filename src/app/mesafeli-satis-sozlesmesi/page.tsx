import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { company } from "@/data/company";
import { FREE_SHIPPING_THRESHOLD, SHIPPING_FEE } from "@/lib/shipping";
import { formatPrice } from "@/lib/format";

export const metadata: Metadata = { title: "Mesafeli Satış Sözleşmesi", description: "Maxycell mesafeli satış sözleşmesi ve ön bilgilendirme koşulları." };

export default function Page() {
  return (
    <LegalPage title="Mesafeli Satış Sözleşmesi" updated="13 Ekim 2026">
      <section>
        <h2>1. Taraflar</h2>
        <p><b>Satıcı:</b> {company.legalName}, {company.address}. <b>Alıcı:</b> sipariş sırasında ad, adres ve iletişim bilgilerini bildiren tüketici.</p>
      </section>
      <section>
        <h2>2. Konu</h2>
        <p>Bu sözleşme, alıcının {company.site.replace("https://", "")} internet sitesinden elektronik ortamda sipariş verdiği, sipariş özetinde nitelikleri ve satış bedeli belirtilen pillerin satışı ve teslimine ilişkin tarafların hak ve yükümlülüklerini 6502 sayılı Tüketicinin Korunması Hakkında Kanun ile Mesafeli Sözleşmeler Yönetmeliği hükümlerine göre düzenler.</p>
      </section>
      <section>
        <h2>3. Ürün, fiyat ve ödeme</h2>
        <ul>
          <li>Ürünün adı, adedi, KDV dahil satış fiyatı ve kargo bedeli sipariş özetinde gösterilir.</li>
          <li>Kargo bedeli {FREE_SHIPPING_THRESHOLD > 0 ? `${formatPrice(FREE_SHIPPING_THRESHOLD)} ve üzeri siparişlerde alınmaz, altında ${formatPrice(SHIPPING_FEE)}'dir` : "sipariş özetinde, teslimat adresine göre gösterilir"}; kapıda ödemede kurye hizmet bedeli ayrıca belirtilir.</li>
          <li>Ödeme; kapıda nakit, kapıda kredi kartı, havale/EFT veya 3D Secure ile kredi/banka kartı yöntemlerinden biriyle yapılır. Kart bilgileri satıcı tarafından saklanmaz.</li>
          <li>Ürün stoklarla sınırlıdır; stokta kalmayan ürün için alıcıya bilgi verilir ve ödeme yapılmışsa bedel iade edilir.</li>
        </ul>
      </section>
      <section>
        <h2>4. Teslimat</h2>
        <p>Sipariş, ödeme onayından (kapıda ödemede sipariş onayından) sonra en geç 3 iş günü içinde kargoya verilir; teslim süresi anlaşmalı kargo firmasının hizmet süresine bağlıdır ve her halde yasal 30 günlük sürenin altındadır. Ayrıntılar için Teslimat sayfasına bakınız.</p>
      </section>
      <section>
        <h2>5. Cayma hakkı</h2>
        <p>Alıcı, ürünün tesliminden itibaren 14 gün içinde herhangi bir gerekçe göstermeksizin ve cezai şart ödemeksizin sözleşmeden cayma hakkına sahiptir. Cayma bildirimi {company.email} adresine veya iade formu ile yapılır; ürün, kullanılmamış ve ambalajı bozulmamış haliyle iade edilir. Bedel, cayma bildiriminin ulaşmasından itibaren 14 gün içinde alıcının ödeme yöntemiyle iade edilir.</p>
        <p>Hijyen, sağlık ve güvenlik nedeniyle ambalajı açılmış, çocuk güvenlikli blisteri kesilmiş veya kullanılmış piller, Yönetmelik uyarınca iade kapsamı dışında olabilir. Ayıplı ürünlerde alıcının yasal seçimlik hakları saklıdır.</p>
      </section>
      <section>
        <h2>6. Uyuşmazlık çözümü</h2>
        <p>Bu sözleşmeden doğan uyuşmazlıklarda, Ticaret Bakanlığınca her yıl ilan edilen parasal sınırlar dahilinde alıcının yerleşim yerindeki Tüketici Hakem Heyetleri ve Tüketici Mahkemeleri yetkilidir.</p>
      </section>
      <section>
        <h2>7. Yürürlük</h2>
        <p>Alıcı, sipariş onayından önce bu sözleşmeyi ve ön bilgilendirme koşullarını elektronik ortamda okuyup kabul ettiğini beyan eder. Sözleşme, siparişin onaylanmasıyla kurulur.</p>
      </section>
    </LegalPage>
  );
}
