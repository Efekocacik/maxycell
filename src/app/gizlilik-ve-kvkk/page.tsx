import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { company } from "@/data/company";

export const metadata: Metadata = { title: "Gizlilik ve KVKK Aydınlatma Metni", description: "Maxycell gizlilik politikası ve 6698 sayılı KVKK kapsamında aydınlatma metni." };

export default function Page() {
  return (
    <LegalPage title="Gizlilik ve KVKK Aydınlatma Metni" updated="13 Ekim 2026">
      <section>
        <h2>Veri sorumlusu</h2>
        <p>6698 sayılı Kişisel Verilerin Korunması Kanunu uyarınca veri sorumlusu {company.legalName}&apos;dir ({company.address}, {company.email}).</p>
      </section>
      <section>
        <h2>İşlenen veriler ve amaçlar</h2>
        <ul>
          <li><b>Kimlik ve iletişim:</b> ad, soyad, e-posta, telefon, teslimat ve fatura adresi. Amaç: siparişin alınması, teslimi, faturalandırılması ve müşteri desteği.</li>
          <li><b>İşlem güvenliği:</b> IP adresi, tarayıcı bilgisi, sipariş kayıtları. Amaç: dolandırıcılığın önlenmesi ve sistem güvenliği.</li>
          <li><b>Ödeme:</b> kart bilgileri satıcı tarafından saklanmaz; doğrudan lisanslı ödeme kuruluşuna (iyzico) iletilir.</li>
          <li><b>Pazarlama (yalnızca onayla):</b> Privé davet listesine yazılan ad ve e-posta; dilediğiniz an ayrılabilirsiniz.</li>
        </ul>
      </section>
      <section>
        <h2>Hukuki sebepler</h2>
        <p>Verileriniz; sözleşmenin kurulması ve ifası, hukuki yükümlülüğün yerine getirilmesi (fatura, vergi mevzuatı), meşru menfaat ve açık rızanız (pazarlama) hukuki sebeplerine dayanılarak işlenir.</p>
      </section>
      <section>
        <h2>Aktarım</h2>
        <p>Veriler; yalnızca sipariş için gerekli ölçüde kargo firmalarına, ödeme kuruluşuna, e-ticaret ve barındırma altyapı sağlayıcılarına ve yetkili kamu kurumlarına aktarılır. Yurt dışında barındırılan altyapılar için KVKK&apos;nın 9. maddesindeki şartlara uyulur.</p>
      </section>
      <section>
        <h2>Saklama süresi</h2>
        <p>Sipariş ve fatura kayıtları ilgili mevzuatta öngörülen süre boyunca, diğer veriler amaç ortadan kalkana kadar saklanır ve sonrasında silinir, yok edilir veya anonim hale getirilir.</p>
      </section>
      <section>
        <h2>Haklarınız</h2>
        <p>KVKK&apos;nın 11. maddesi uyarınca verilerinizin işlenip işlenmediğini öğrenme, bilgi talep etme, düzeltme, silme, aktarılan üçüncü kişileri öğrenme ve itiraz etme haklarına sahipsiniz. Başvurularınızı {company.email} adresine iletebilirsiniz; talepler en geç 30 gün içinde sonuçlandırılır.</p>
      </section>
      <section>
        <h2>Çerezler</h2>
        <p>Site, yalnızca sepetinizi hatırlamak ve oturum güvenliği için zorunlu çerezleri ve yerel depolamayı kullanır; reklam veya izleme çerezi kullanılmaz.</p>
      </section>
    </LegalPage>
  );
}
