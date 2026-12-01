import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { company, isRealValue } from "@/data/company";
import { OPENED_PACK_RULE, REFUND_RULE, RETURN_SHIPPING_NOTE } from "@/lib/legalCopy";

export const metadata: Metadata = { title: "İade ve İptal Koşulları", description: "Maxycell sipariş iptali, 14 gün cayma hakkı, cayma formu ve iade süreci." };

export default function Page() {
  // The standard form as plain text, so it can be pasted into an e-mail or printed; the mailto link pre-fills it.
  const recipient = [company.legalName, company.address, company.email, company.kep && `KEP: ${company.kep}`].filter(Boolean).join(", ");
  const formText = [
    `Kime: ${recipient}`,
    "Sözleşmeden cayma hakkımı kullandığımı beyan ederim.",
    "Sipariş no / sipariş tarihi: ",
    "Teslim tarihi: ",
    "Cayma konusu ürün(ler) ve adet: ",
    "Tüketicinin adı soyadı: ",
    "Tüketicinin adresi: ",
    "Tarih: ",
  ].join("\n");
  const mailto = isRealValue(company.email) ? `mailto:${company.email}?subject=${encodeURIComponent("Cayma bildirimi")}&body=${encodeURIComponent(formText)}` : null;

  return (
    <LegalPage title="İade ve İptal Koşulları">
      <section>
        <h2>Sipariş iptali</h2>
        <p>Kargoya verilmemiş siparişler, {company.email} adresine yazarak veya telefonla ücretsiz iptal edilir. Kartla ödenmiş siparişlerde bedel, iptalden itibaren 14 gün içinde aynı karta iade edilir; bankanızın yansıtma süresi ayrıca geçerlidir.</p>
      </section>
      <section>
        <h2>14 gün cayma hakkı</h2>
        <ul>
          <li>Teslimden itibaren 14 gün içinde gerekçe göstermeden cayma hakkınızı kullanabilirsiniz.</li>
          <li>Cayma bildirimini {company.legalName} adına {company.email} adresine e-posta ile{company.kep ? `, ${company.kep} KEP adresine` : ""} veya aşağıdaki Cayma Formu ile {company.address} adresine yazılı olarak yapabilirsiniz.</li>
          <li>Ürün kullanılmamış ve ambalajı (çocuk güvenlikli blister dahil) açılmamış olmalıdır.</li>
          <li>{RETURN_SHIPPING_NOTE}</li>
          <li>{REFUND_RULE}</li>
        </ul>
      </section>
      <section>
        <h2>İade edilemeyen durumlar</h2>
        <p>{OPENED_PACK_RULE}</p>
      </section>
      <section>
        <h2>Hasarlı veya hatalı ürün</h2>
        <p>Teslimat sırasında paket hasarlıysa tutanak tutturup teslim almayın ve bize bildirin. Hatalı veya ayıplı üründe ücretsiz değişim, bedel iadesi veya indirim haklarınız saklıdır.</p>
      </section>
      <section id="cayma-formu" className="scroll-mt-24">
        <h2>Cayma Formu</h2>
        <p>Sözleşmeden cayma hakkınızı kullanmak istediğinizde bu standart formu doldurup yukarıdaki adrese gönderebilirsiniz; form kullanmak zorunlu değildir, açık bir cayma bildirimi de yeterlidir.</p>
        <div className="mt-4 rounded-2xl border border-line bg-surface p-5 text-sm">
          <p><b>Kime:</b> {recipient}</p>
          <p className="mt-3">Aşağıdaki ürün(ler)in satışına ilişkin sözleşmeden cayma hakkımı kullandığımı beyan ederim.</p>
          <ul className="mt-3 !space-y-2">
            {["Sipariş no / sipariş tarihi", "Teslim tarihi", "Cayma konusu ürün(ler) ve adet", "Tüketicinin adı soyadı", "Tüketicinin adresi", "Tüketicinin imzası (yalnızca kâğıt üzerinde gönderilirse)", "Tarih"].map((f) => (
              <li key={f}>{f}: <span className="inline-block w-40 border-b border-dotted border-ink-2 align-bottom" aria-hidden="true">&nbsp;</span></li>
            ))}
          </ul>
        </div>
        {mailto && <p className="mt-4"><a href={mailto}>Formu e-posta ile gönder</a> (e-posta uygulamanızda önceden doldurulmuş olarak açılır).</p>}
      </section>
    </LegalPage>
  );
}
