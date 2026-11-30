import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { company } from "@/data/company";
import { PRIVACY_TITLE } from "@/lib/legalCopy";

export const metadata: Metadata = { title: PRIVACY_TITLE, description: "Maxycell gizlilik politikası ve 6698 sayılı KVKK kapsamında aydınlatma metni." };

/** Which data, why, on what legal ground, who receives it and for how long. Retention periods are the owner's / lawyer's to confirm. */
const rows: { data: string; purpose: string; basis: string; recipients: string; keep: string }[] = [
  {
    data: "Kimlik ve iletişim: ad, soyad, e-posta, telefon; teslimat ve fatura adresi",
    purpose: "Siparişin alınması, teslimi, faturalandırılması, cayma ve iade işlemleri, müşteri desteği",
    basis: "Sözleşmenin kurulması ve ifası; hukuki yükümlülüğün yerine getirilmesi (fatura, vergi mevzuatı)",
    recipients: "Kargo firması, mağaza altyapısı sağlayıcısı, yetkili kamu kurumları",
    keep: "Sipariş ve fatura kayıtları için yasal süre (10 yıl). Siparişlerin hazırlanıp takip edilmesi için sitenin sunucusunda tutulan ayrı sipariş kopyası en çok 1 yıl saklanır, sonra silinir",
  },
  {
    data: "Ödeme bilgisi: ödeme yöntemi ve ödeme sonucu. Kart bilgileri bu sitede saklanmaz; doğrudan lisanslı ödeme kuruluşuna (iyzico) iletilir",
    purpose: "Kart, havale/EFT ve kapıda ödemelerin alınması ve doğrulanması",
    basis: "Sözleşmenin kurulması ve ifası",
    recipients: "Ödeme kuruluşu, banka",
    keep: "Sipariş kaydıyla birlikte (10 yıl)",
  },
  {
    data: "İşlem güvenliği: IP adresi, tarayıcı bilgisi, sunucu günlükleri, sipariş onay kaydı (tarih, saat ve metin sürümü)",
    purpose: "Dolandırıcılığın ve kötüye kullanımın önlenmesi, sistem güvenliği, onayın ispatı",
    basis: "Meşru menfaat; hukuki yükümlülük",
    recipients: "Barındırma ve altyapı sağlayıcıları",
    keep: "Güvenlik günlükleri barındırma sağlayıcısının günlük döngüsü süresince; onay kaydı sipariş kaydıyla birlikte",
  },
  {
    data: "Bayilik başvurusu: ad, firma, telefon, e-posta, şehir, işletme türü, tahmini alım miktarı, not",
    purpose: "Başvurunun değerlendirilmesi ve size dönüş yapılması",
    basis: "Başvurunuz üzerine sözleşme öncesi işlemlerin yürütülmesi",
    recipients: "Form kayıtlarının tutulduğu sunucu veya kayıt hizmeti sağlayıcısı",
    keep: "Ticari ilişki kurulmazsa başvurudan itibaren en çok 2 yıl; kurulursa ilişki süresince ve sonrasında yasal süre",
  },
  {
    data: "Maxycell Privé: ad, e-posta, ticari elektronik ileti onayı kaydı (tarih, saat, metin sürümü, IP adresi, tarayıcı bilgisi)",
    purpose: "Davet, lansman ve yeni ürün bildirimlerinin e-posta ile gönderilmesi",
    basis: "Açık rıza (ticari elektronik ileti onayı); onayın ispatı için meşru menfaat",
    recipients: "Form kayıtlarının tutulduğu sunucu veya kayıt hizmeti sağlayıcısı",
    keep: "Onayı geri alana kadar; geri alındığında listeden çıkarılır, ispat kaydı yasal süre boyunca ayrı tutulur",
  },
];

const rights = [
  "kişisel verilerinizin işlenip işlenmediğini öğrenme,",
  "işlenmişse buna ilişkin bilgi talep etme,",
  "işlenme amacını ve amacına uygun kullanılıp kullanılmadığını öğrenme,",
  "yurt içinde veya yurt dışında verilerin aktarıldığı üçüncü kişileri bilme,",
  "eksik veya yanlış işlenmişse düzeltilmesini isteme,",
  "KVKK'nın 7. maddesindeki şartlar çerçevesinde silinmesini veya yok edilmesini isteme,",
  "düzeltme, silme ve yok etme işlemlerinin verilerin aktarıldığı üçüncü kişilere bildirilmesini isteme,",
  "işlenen verilerin münhasıran otomatik sistemlerle analiz edilmesi sonucunda aleyhinize bir sonuç çıkmasına itiraz etme,",
  "kanuna aykırı işlenmesi sebebiyle zarara uğramanız hâlinde zararın giderilmesini talep etme.",
];

export default function Page() {
  return (
    <LegalPage title={PRIVACY_TITLE} showVersion>
      <section>
        <h2>Veri sorumlusu</h2>
        <p>6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) uyarınca veri sorumlusu {company.legalName}&apos;dir. Adres: {company.address}. E-posta: {company.email}. Telefon: {company.phone}.{company.kep ? ` KEP adresi: ${company.kep}.` : ""}</p>
      </section>
      <section>
        <h2>Verilerin toplanma yöntemi</h2>
        <p>Verileriniz doğrudan sizden; sipariş (ödeme) formu, bayilik başvuru formu, Maxycell Privé davet formu ve e-posta/telefon yazışmalarınız aracılığıyla, elektronik ortamda toplanır. Siteyi ziyaret ettiğinizde IP adresi ve tarayıcı bilgisi gibi teknik veriler sunucu günlüklerine otomatik olarak kaydedilir.</p>
      </section>
      <section>
        <h2>İşlenen veriler, amaçlar, hukuki sebepler ve saklama</h2>
        <div className="overflow-x-auto rounded-2xl border border-line">
          <table className="w-full min-w-[44rem] border-collapse text-left text-sm">
            <caption className="sr-only">Kişisel veri kategorileri, işleme amaçları, hukuki sebepler, alıcı grupları ve saklama süreleri</caption>
            <thead className="bg-surface text-ink">
              <tr>
                {["Veri", "Amaç", "Hukuki sebep", "Alıcılar", "Saklama"].map((h) => (
                  <th key={h} scope="col" className="border-b border-line px-3 py-2.5 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.data} className="align-top [&:not(:last-child)>*]:border-b [&>*]:border-line">
                  <th scope="row" className="px-3 py-3 font-medium text-ink">{r.data}</th>
                  <td className="px-3 py-3">{r.purpose}</td>
                  <td className="px-3 py-3">{r.basis}</td>
                  <td className="px-3 py-3">{r.recipients}</td>
                  <td className="px-3 py-3">{r.keep}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3">Saklama süresi dolan veriler silinir, yok edilir veya anonim hale getirilir.</p>
      </section>
      <section>
        <h2>Aktarım</h2>
        <p>Veriler; yalnızca yukarıdaki amaçlar için gerekli ölçüde kargo firmalarına, ödeme kuruluşuna, e-ticaret ve barındırma altyapı sağlayıcılarına, form kayıtlarını tutan hizmet sağlayıcılarına ve yetkili kamu kurumlarına aktarılır. Yurt dışında barındırılan veya yurt dışında hizmet veren altyapı sağlayıcıları söz konusu olduğunda aktarım, KVKK&apos;nın 9. maddesindeki şartlara uygun olarak yapılır.</p>
      </section>
      <section>
        <h2>Ticari elektronik ileti (Privé)</h2>
        <p>Maxycell Privé davet formunda ticari elektronik ileti onayı, KVKK aydınlatmasından ayrı bir kutucukla ve ayrıca istenir; kutucuk işaretlenmeden kayıt yapılmaz. Onayınızı dilediğiniz an gerekçe göstermeden, {company.email} adresine yazarak geri alabilirsiniz.</p>
      </section>
      <section>
        <h2>Haklarınız ve başvuru yolları</h2>
        <p>KVKK&apos;nın 11. maddesi uyarınca şu haklara sahipsiniz:</p>
        <ul>
          {rights.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        <p className="mt-3">Başvurularınızı kimliğinizi belirten yazılı dilekçeyle {company.address} adresine, {company.kep ? `${company.kep} KEP adresine veya ` : ""}{company.email} adresine iletebilirsiniz. Talepler, niteliğine göre en geç 30 gün içinde ücretsiz olarak sonuçlandırılır; işlemin ayrıca bir maliyeti gerektirmesi hâlinde Kurulca belirlenen tarife uygulanabilir. Yanıtı yetersiz bulursanız Kişisel Verileri Koruma Kurulu&apos;na şikâyet hakkınız saklıdır.</p>
      </section>
      <section>
        <h2>Çerezler ve yerel depolama</h2>
        <p>Sepetiniz tarayıcınızın yerel depolamasında, ödeme formunda yazdığınız iletişim ve adres bilgileri ise yalnızca ödeme alınamazsa formu yeniden doldurmanız gerekmesin diye tarayıcı oturumunuzda (sekme kapanınca silinir) geçici olarak tutulur; kart bilgisi hiçbir yerde saklanmaz. Sipariş verdiğinizde, sipariş onay sayfanızı yalnızca sizin görebilmeniz için imzalı ve kısa ömürlü bir çerez bırakılır. Reklam, izleme veya analiz çerezi kullanılmaz. Kartla ödeme güvenli ödeme sayfasında yapılır; bu sayfada ödeme kuruluşu kendi çerezlerini kullanabilir.</p>
      </section>
    </LegalPage>
  );
}
