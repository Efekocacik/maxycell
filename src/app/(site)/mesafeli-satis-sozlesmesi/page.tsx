import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { company, sellerRows } from "@/data/company";
import { COD_FEE_NOTE, DISPATCH_LIMIT, DISPATCH_NOTE, SHIPPING_FEE_NOTE } from "@/lib/shipping";
import { COMPLAINT_ROUTE, CONTRACT_TITLE, OPENED_PACK_RULE, REFUND_RULE, RETURN_SHIPPING_NOTE, WITHDRAWAL_FORM_PATH } from "@/lib/legalCopy";

export const metadata: Metadata = { title: CONTRACT_TITLE, description: "Maxycell ön bilgilendirme formu ve mesafeli satış sözleşmesi: satıcı bilgileri, fiyat, teslimat, cayma hakkı ve başvuru yolları." };

const siteHost = company.site.replace("https://", "").replace("http://", "");

export default function Page() {
  return (
    <LegalPage title={CONTRACT_TITLE} showVersion>
      <section>
        <h2>Bölüm A · Ön Bilgilendirme Formu</h2>
        <p>Sipariş vermeden önce, 6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği uyarınca bilmeniz gereken bilgiler aşağıdadır.</p>

        <h3>A1. Satıcı</h3>
        <ul>
          {sellerRows.map((r) => (
            <li key={r.label}><b>{r.label}:</b> {r.value}</li>
          ))}
        </ul>

        <h3>A2. Ürünün temel nitelikleri</h3>
        <p>Ürünün adı, tipi, voltajı, ebadı, paket adedi ve diğer temel nitelikleri ürün sayfasında ve sipariş özetinde gösterilir. Ürünler stokla sınırlıdır.</p>

        <h3>A3. Toplam fiyat</h3>
        <p>Ürün fiyatları Türk lirası ve KDV dahildir. Sipariş özetindeki toplam tutar; ürün bedelini, kargo bedelini ve varsa kapıda ödeme hizmet bedelini ayrı ayrı gösterir. {SHIPPING_FEE_NOTE} {COD_FEE_NOTE}</p>

        <h3>A4. Ödeme ve teslimat</h3>
        <p>Ödeme; kapıda nakit, kapıda kredi kartı, havale/EFT veya 3D Secure ile kredi/banka kartı yöntemlerinden biriyle yapılır. {DISPATCH_NOTE} {DISPATCH_LIMIT} Teslim süresi anlaşmalı kargo firmasının hizmet süresine bağlıdır ve her halde yasal 30 günlük süreyi aşmaz. Ayrıntılar için <Link href="/teslimat">Teslimat</Link> sayfasına bakınız.</p>

        <h3>A5. Cayma hakkı ve kullanılması</h3>
        <p>Ürünün tesliminden itibaren 14 gün içinde gerekçe göstermeden ve cezai şart ödemeden sözleşmeden cayma hakkınız vardır. Cayma bildirimini {company.legalName} adına {company.email} adresine{company.kep ? `, ${company.kep} KEP adresine` : ""} veya {company.address} adresine yazılı olarak yapabilirsiniz; <Link href={WITHDRAWAL_FORM_PATH}>Cayma Formu</Link>nu kullanmak zorunlu değildir. {RETURN_SHIPPING_NOTE} {REFUND_RULE}</p>

        <h3>A6. Cayma hakkının kullanılamadığı haller</h3>
        <p>{OPENED_PACK_RULE}</p>

        <h3>A7. Şikâyet ve başvuru yolları</h3>
        <p>Şikâyet ve talepleriniz için {company.email} adresine yazabilir veya {company.phone} numarasını arayabilirsiniz. {COMPLAINT_ROUTE}</p>
      </section>

      <section>
        <h2>Bölüm B · Mesafeli Satış Sözleşmesi</h2>

        <h3>1. Taraflar</h3>
        <p><b>Satıcı:</b> {company.legalName}, {company.address}. <b>Alıcı:</b> sipariş sırasında ad, adres ve iletişim bilgilerini bildiren tüketici.</p>

        <h3>2. Konu</h3>
        <p>Bu sözleşme, alıcının {siteHost} internet sitesinden elektronik ortamda sipariş verdiği, sipariş özetinde nitelikleri ve satış bedeli belirtilen pillerin satışı ve teslimine ilişkin tarafların hak ve yükümlülüklerini 6502 sayılı Tüketicinin Korunması Hakkında Kanun ile Mesafeli Sözleşmeler Yönetmeliği hükümlerine göre düzenler.</p>

        <h3>3. Ürün, fiyat ve ödeme</h3>
        <ul>
          <li>Ürünün adı, adedi, KDV dahil satış fiyatı ve kargo bedeli sipariş özetinde gösterilir.</li>
          <li>{SHIPPING_FEE_NOTE} {COD_FEE_NOTE}</li>
          <li>Ödeme; kapıda nakit, kapıda kredi kartı, havale/EFT veya 3D Secure ile kredi/banka kartı yöntemlerinden biriyle yapılır. Kart bilgileri satıcı tarafından saklanmaz.</li>
          <li>Ürün stoklarla sınırlıdır; stokta kalmayan ürün için alıcıya bilgi verilir ve ödeme yapılmışsa bedel iade edilir.</li>
        </ul>

        <h3>4. Teslimat</h3>
        <p>{DISPATCH_NOTE} {DISPATCH_LIMIT} Teslim süresi anlaşmalı kargo firmasının hizmet süresine bağlıdır ve her halde yasal 30 günlük sürenin altındadır. Ayrıntılar için <Link href="/teslimat">Teslimat</Link> sayfasına bakınız.</p>

        <h3>5. Cayma hakkı</h3>
        <p>Alıcı, ürünün tesliminden itibaren 14 gün içinde herhangi bir gerekçe göstermeksizin ve cezai şart ödemeksizin sözleşmeden cayma hakkına sahiptir. Cayma bildirimi {company.email} adresine veya <Link href={WITHDRAWAL_FORM_PATH}>Cayma Formu</Link> ile {company.address} adresine yapılır; ürün, kullanılmamış ve ambalajı bozulmamış haliyle iade edilir. {RETURN_SHIPPING_NOTE} {REFUND_RULE}</p>
        <p>{OPENED_PACK_RULE}</p>

        <h3>6. Uyuşmazlık çözümü</h3>
        <p>Şikâyetler için {company.email} adresine yazılabilir. {COMPLAINT_ROUTE}</p>

        <h3>7. Yürürlük</h3>
        <p>Alıcı, sipariş onayından önce Bölüm A&apos;daki Ön Bilgilendirme Formu&apos;nu ve bu sözleşmeyi elektronik ortamda okuyup onayladığını beyan eder. Sözleşme, siparişin onaylanmasıyla kurulur.</p>
      </section>
    </LegalPage>
  );
}
