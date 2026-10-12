import type { Metadata } from "next";
import Image from "next/image";
import { Reveal } from "@/components/Reveal";

export const metadata: Metadata = { title: "Hakkımızda", description: "Maxycell New York: düğme pil tasarımı, kalite kontrol ve Türkiye distribütörlüğü." };

export default function AboutPage() {
  return (
    <div className="container-x py-14">
      <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:items-center">
        <Reveal>
          <p className="label-mono">Hakkımızda</p>
          <h1 className="mt-2 text-4xl font-extrabold tracking-tight sm:text-5xl">New York tasarımı, Türkiye&apos;de güvenilir tedarik</h1>
          <p className="mt-6 leading-relaxed text-ink-2">
            Maxycell, saatçiden anahtarcıya, elektronikçiden eczaneye kadar her gün düğme pil satan işletmeler için tasarlandı.
            Ürün gamımızda 8 lityum CR modeli, 6 alkalin AG modeli ve 4 özel boy alkalin pil bulunur; hepsi cıvasız formül,
            CE/RoHS uyumu ve çocuk güvenlikli blister ambalajla gelir.
          </p>
          <p className="mt-4 leading-relaxed text-ink-2">
            Her parti, voltaj sabitliği ve kaçak akım testlerinden geçer. Blister üzerindeki QR kod ile ürün bilgisine ve güvenlik uyarılarına anında ulaşırsınız.
          </p>
          <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-line pt-6">
            {[["18", "model"], ["3", "kimya ailesi"], ["%0", "cıva"]].map(([k, v]) => (
              <div key={v}><dt className="text-3xl font-extrabold">{k}</dt><dd className="label-mono">{v}</dd></div>
            ))}
          </dl>
        </Reveal>
        <Reveal delay={0.15} className="card relative aspect-square overflow-hidden bg-gradient-to-br from-blue-soft to-white">
          <div className="absolute inset-0 grid-bg" />
          <Image src="/products/cr2450/front-md.webp" alt="Maxycell CR2450" fill priority sizes="(max-width: 1024px) 100vw, 50vw" className="object-contain p-12 drop-shadow-[0_30px_40px_rgba(21,103,230,0.25)] animate-float" />
        </Reveal>
      </div>
    </div>
  );
}
