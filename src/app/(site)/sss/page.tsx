import type { Metadata } from "next";
import { Reveal } from "@/components/Reveal";
import { COD_FEE_NOTE, DISPATCH_LIMIT, DISPATCH_NOTE, SHIPPING_FEE_NOTE } from "@/lib/shipping";
import { OPENED_PACK_RULE } from "@/lib/legalCopy";
import { jsonLd as jsonLdString } from "@/lib/jsonld";

export const metadata: Metadata = { title: "Sık Sorulan Sorular" };

const faqs = [
  { id: "esdeger", q: "LR44 ile AG13 aynı pil mi?", a: "Evet. AG13, LR44, A76 ve L1154 aynı ölçü ve voltajdaki 1.5V alkalin düğme pilin farklı üretici kodlarıdır. SR44 / 357 gibi gümüş oksit kodlu piller aynı ölçüdedir ancak farklı kimyadadır (yaklaşık 1.55V); cihazınız izin veriyorsa kullanılabilir. Ürün sayfalarındaki “eşdeğer kodlar” satırı karşılıkları listeler." },
  { id: "cr2032-cr2025", q: "CR2032 yerine CR2025 kullanabilir miyim?", a: "İkisi de 3V ve 20 mm çapındadır; fark kalınlıktadır (3.2 mm / 2.5 mm). CR2025, CR2032 yuvasında temas kaybına yol açabilir; mümkünse cihazın belirttiği kodu kullanın." },
  { id: "teslimat", q: "Teslimat ne kadar sürer, kargo ücreti nedir?", a: `${DISPATCH_NOTE} ${DISPATCH_LIMIT} Teslimat, kargoya verildikten sonra 1–3 iş günüdür. ${SHIPPING_FEE_NOTE}` },
  { id: "kapida", q: "Kapıda ödeme nasıl çalışır?", a: `Siparişte “Kapıda Nakit” veya “Kapıda Kredi Kartı” seçin; kurye teslimatta tahsil eder. ${COD_FEE_NOTE}` },
  { id: "iade", q: "İade koşulları nelerdir?", a: `Ambalajı açılmamış ürünleri teslimden itibaren 14 gün içinde gerekçe göstermeden iade edebilirsiniz. ${OPENED_PACK_RULE} Cayma Formu İade ve İptal sayfasındadır.` },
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
