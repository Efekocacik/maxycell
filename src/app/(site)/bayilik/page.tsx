import type { Metadata } from "next";
import { Boxes, PackageCheck, Percent, Phone, Mail, MessageCircle, Truck } from "lucide-react";
import { Reveal } from "@/components/Reveal";
import { DealerForm } from "@/components/DealerForm";
import { company } from "@/data/company";
import { DeliveryTruck } from "@/components/DeliveryTruck";
import { getCatalog } from "@/lib/catalog";
import { countListedModels } from "@/lib/packs";
import { DISPATCH_NOTE, DISPATCH_SHORT } from "@/lib/shipping";

export const metadata: Metadata = {
  title: "Bayilik ve Toptan Satış",
  description: `Maxycell bayilik başvurusu: saatçi, anahtarcı, elektronik ve market işletmeleri için toptan fiyat teklifi ve koli bazlı sipariş; ${DISPATCH_SHORT}.`,
};

// The model figure counts what the store sells ("Yakında" models left out): rebuilt with the catalogue every minute.
export const revalidate = 60; // = STORE_REVALIDATE_SECONDS (must be a literal)

const benefitsFor = (models: number) => [
  { icon: Percent, title: "Toptan fiyat teklifi", text: "Aylık alım miktarınıza göre size özel fiyat teklifi hazırlıyoruz." },
  { icon: Boxes, title: `${models} model, tek tedarikçi`, text: "Lityum CR, alkalin AG ve özel boy piller tek katalogda; güncel stok her ürün sayfasında görünür." },
  // The full conditional sentence sits right above in the delivery card; this card and the steps use the short form.
  { icon: Truck, title: "Hızlı sevkiyat", text: `${DISPATCH_SHORT}.` },
  // No CE / RoHS or mercury-free claim until the owner supplies the declarations and test reports (same rule as /hakkimizda).
  { icon: PackageCheck, title: "Güvenli ambalaj", text: "Çocuk güvenlikli blister ambalaj." },
];

const steps = [
  ["1", "Formu doldurun", "İşletmenizi ve tahmini alımınızı bize bildirin."],
  ["2", "Size dönelim", "Telefon ya da e-posta ile fiyat teklifini iletiriz."],
  ["3", "İlk siparişi verin", `${DISPATCH_SHORT}.`],
];

export default async function DealerPage() {
  const benefits = benefitsFor(countListedModels(await getCatalog()));
  const waDigits = company.whatsapp.replace(/\D/g, "");
  const phoneDigits = company.phone.replace(/[^\d+]/g, "");
  const hasPhone = phoneDigits.length > 5;
  return (
    <div className="container-x py-14 sm:py-20">
      <div className="grid gap-12 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <div>
          <Reveal>
            <p className="label-mono">Bayilik ve toptan</p>
            <h1 className="display mt-4 text-[clamp(2.4rem,5.6vw,4.8rem)]">Maxycell&apos;i rafınıza taşıyın.</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-2">
              Saatçi, anahtarcı, elektronikçi ve market işletmeleri için toptan fiyat, koli bazlı sipariş ve hızlı sevkiyat. Formu doldurun, size dönelim.
            </p>
            <div className="mt-6 inline-flex items-center gap-3 rounded-2xl bg-white p-3 pr-5 shadow-[0_18px_40px_-24px_rgba(12,16,24,0.5)] ring-1 ring-line">
              <DeliveryTruck className="h-10 w-[4.5rem]" />
              <span className="text-sm leading-snug"><b className="block font-semibold">Ertesi gün kargoda</b><span className="text-xs text-ink-2">{DISPATCH_NOTE}</span></span>
            </div>
          </Reveal>

          <Reveal stagger className="mt-10 grid gap-3 sm:grid-cols-2">
            {benefits.map((b) => (
              <div key={b.title} className="flex items-start gap-3 rounded-2xl bg-surface-2 p-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue text-white"><b.icon size={19} aria-hidden="true" /></span>
                <span><span className="block font-semibold">{b.title}</span><span className="mt-0.5 block text-sm leading-snug text-ink-2">{b.text}</span></span>
              </div>
            ))}
          </Reveal>

          <Reveal className="mt-10">
            <h2 className="label-mono">Nasıl işler?</h2>
            <ol className="mt-4 grid gap-4 sm:grid-cols-3">
              {steps.map(([n, t, d]) => (
                <li key={n} className="border-t border-ink pt-3">
                  <span className="font-mono text-sm text-muted">{n}</span>
                  <p className="mt-1 font-semibold">{t}</p>
                  <p className="mt-1 text-sm text-ink-2">{d}</p>
                </li>
              ))}
            </ol>
          </Reveal>
        </div>

        <div className="lg:pt-6">
          <Reveal delay={0.1}>
            <DealerForm whatsapp={waDigits} />
          </Reveal>
          <Reveal delay={0.15} className="mt-5 grid gap-2 text-sm">
            <p className="label-mono">Doğrudan ulaşın</p>
            {waDigits && <a href={`https://wa.me/${waDigits}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 hover:border-ink"><MessageCircle size={18} /> WhatsApp · {company.whatsapp}</a>}
            {hasPhone && <a href={`tel:${phoneDigits}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 hover:border-ink"><Phone size={18} /> {company.phone}</a>}
            <a href={`mailto:${company.email}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 hover:border-ink"><Mail size={18} /> {company.email}</a>
          </Reveal>
        </div>
      </div>
    </div>
  );
}
