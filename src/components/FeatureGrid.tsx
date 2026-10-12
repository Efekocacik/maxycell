import { Leaf, ShieldCheck, Thermometer, Timer, Truck, Wallet } from "lucide-react";
import { Reveal } from "./Reveal";

const features = [
  { Icon: Timer, title: "10 yıla varan raf ömrü", text: "Lityum serisinde düşük kendi kendine deşarj; yedek pil çekmecede yıllarca bekler." },
  { Icon: Leaf, title: "%0 cıva, %0 kadmiyum", text: "Çevreye ve çocuklara duyarlı formül. RoHS uyumlu, CE işaretli." },
  { Icon: Thermometer, title: "-30°C … +60°C", text: "Araç anahtarından dış mekân sensörüne, geniş sıcaklık aralığında kararlı voltaj." },
  { Icon: ShieldCheck, title: "Çocuk güvenlikli blister", text: "Her göz tek tek kesilir; kalan piller ambalajında korunmaya devam eder." },
  { Icon: Wallet, title: "Kapıda ödeme", text: "Nakit ya da kart. Ürünü görmeden ödemeyin." },
  { Icon: Truck, title: "Aynı gün kargo", text: "Saat 15:00'a kadar verilen siparişler aynı gün yola çıkar. 500 ₺ üzeri ücretsiz." },
];

export function FeatureGrid() {
  return (
    <Reveal stagger={0.08} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {features.map(({ Icon, title, text }) => (
        <div key={title} className="card group p-6 transition-all hover:-translate-y-0.5 hover:border-blue-glow/60">
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-blue-soft text-blue transition-colors group-hover:bg-blue group-hover:text-white">
            <Icon size={20} />
          </div>
          <h3 className="mt-4 font-bold">{title}</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
        </div>
      ))}
    </Reveal>
  );
}
