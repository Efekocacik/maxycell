import type { Metadata } from "next";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { Reveal } from "@/components/Reveal";
import { company } from "@/data/company";

export const metadata: Metadata = { title: "İletişim", description: "Maxycell satış, bayilik ve destek iletişim kanalları." };

export default function ContactPage() {
  const waDigits = company.whatsapp.replace(/\D/g, "");
  const phoneDigits = company.phone.replace(/[^\d+]/g, "");
  const channels = [
    waDigits ? { Icon: MessageCircle, t: "WhatsApp", d: "Hızlı sipariş ve stok sorusu", v: company.whatsapp, href: `https://wa.me/${waDigits}` } : null,
    { Icon: Mail, t: "E-posta", d: "Sipariş, toptan ve bayilik", v: company.email, href: `mailto:${company.email}` },
    phoneDigits.length > 5 ? { Icon: Phone, t: "Telefon", d: "Hafta içi 09:00–18:00", v: company.phone, href: `tel:${phoneDigits}` } : null,
  ].filter(Boolean) as { Icon: typeof Mail; t: string; d: string; v: string; href: string }[];

  return (
    <div className="container-x py-14 sm:py-20">
      <p className="label-mono">İletişim</p>
      <h1 className="mt-3 text-4xl font-medium tracking-tight sm:text-5xl">Bize ulaşın</h1>
      <p className="mt-3 max-w-xl text-muted">Sipariş, toptan fiyat listesi ve bayilik için aşağıdaki kanallardan yazın; iş günlerinde 2 saat içinde dönüş yapıyoruz.</p>
      <Reveal stagger className="mt-10 grid gap-4 md:grid-cols-3">
        {channels.map(({ Icon, t, d, v, href }) => (
          <a key={t} href={href} className="card group p-6 transition-colors hover:border-white/25">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-blue-soft text-blue-glow"><Icon size={20} /></span>
            <p className="mt-4 font-bold">{t}</p>
            <p className="text-sm text-muted">{d}</p>
            <p className="mt-3 font-mono text-sm">{v}</p>
          </a>
        ))}
      </Reveal>
      <address className="mt-10 max-w-xl text-sm not-italic leading-relaxed text-muted">
        {company.legalName}<br />{company.address}
      </address>
    </div>
  );
}
