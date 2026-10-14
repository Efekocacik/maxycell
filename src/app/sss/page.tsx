import type { Metadata } from "next";
import { Reveal } from "@/components/Reveal";
import { formatPrice } from "@/lib/format";
import { COD_FEE, FREE_SHIPPING_THRESHOLD, SHIPPING_FEE } from "@/lib/shipping";
import { jsonLd as jsonLdString } from "@/lib/jsonld";

export const metadata: Metadata = { title: "Sık Sorulan Sorular" };

const shippingFee = FREE_SHIPPING_THRESHOLD > 0
  ? `${formatPrice(FREE_SHIPPING_THRESHOLD)} ve üzeri siparişlerde kargo ücretsizdir, altında ${formatPrice(SHIPPING_FEE)} uygulanır.`
  : "Kargo ücreti ödeme adımında adresinize göre hesaplanıp gösterilir.";
const codFee = COD_FEE > 0 ? `Kargo firması kapıda ödeme için ${formatPrice(COD_FEE)} hizmet bedeli alır.` : "Kapıda ödeme için ek hizmet bedeli alınmaz.";

const faqs = [
  { id: "esdeger", q: "LR44 ile AG13 aynı pil mi?", a: "Evet. AG13, LR44, 357, A76 ve L1154 aynı ölçü ve voltajdaki 1.5V alkalin düğme pilin farklı üretici kodlarıdır. Ürün sayfalarındaki “eşdeğer kodlar” satırı tüm karşılıkları listeler." },
  { id: "cr2032-cr2025", q: "CR2032 yerine CR2025 kullanabilir miyim?", a: "İkisi de 3V ve 20 mm çapındadır; fark kalınlıktadır (3.2 mm / 2.5 mm). CR2025, CR2032 yuvasında temas kaybına yol açabilir; mümkünse cihazın belirttiği kodu kullanın." },
  { id: "teslimat", q: "Teslimat ne kadar sürer, kargo ücreti nedir?", a: `Saat 15:00'a kadar verilen siparişler aynı gün, sonrası ertesi iş günü kargoya verilir; teslimat 1–3 iş günüdür. ${shippingFee}` },
  { id: "kapida", q: "Kapıda ödeme nasıl çalışır?", a: `Siparişte “Kapıda Nakit” veya “Kapıda Kredi Kartı” seçin; kurye teslimatta tahsil eder. ${codFee}` },
  { id: "iade", q: "İade koşulları nelerdir?", a: "Ambalajı açılmamış ürünleri 14 gün içinde koşulsuz iade edebilirsiniz. Açılmış blisterler hijyen ve güvenlik nedeniyle iade alınmaz; üretim hatalarında değişim yapılır." },
  { id: "raf", q: "Pillerin raf ömrü ne kadar?", a: "Lityum CR serisi 10 yıla, alkalin seriler 5 yıla kadar raf ömrüne sahiptir. Serin ve kuru ortamda, orijinal blisterinde saklayın." },
  { id: "guvenlik", q: "Düğme piller çocuklar için tehlikeli mi?", a: "Evet, yutulması ciddi yaralanmaya yol açar. Bu nedenle tüm Maxycell blisterleri çocuk güvenlikli tasarımdadır ve her göz tek tek kesilir. Pilleri çocukların ulaşamayacağı yerde saklayın." },
];

export default function FaqPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
  return (
    <div className="container-x py-14">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <p className="label-mono">Destek</p>
      <h1 className="mt-2 text-4xl font-medium tracking-tight sm:text-5xl">Sık sorulan sorular</h1>
      <Reveal stagger={0.06} className="mt-10 max-w-3xl space-y-3">
        {faqs.map((f) => (
          <details key={f.id} id={f.id} className="card group p-5 open:border-blue-glow/60">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
              {f.q}
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-2 text-lg transition group-open:rotate-45 group-open:bg-blue group-open:text-white">+</span>
            </summary>
            <p className="mt-3 text-sm leading-relaxed text-ink-2">{f.a}</p>
          </details>
        ))}
      </Reveal>
    </div>
  );
}
