import type { Metadata } from "next";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { Reveal } from "@/components/Reveal";

export const metadata: Metadata = { title: "İletişim", description: "Maxycell satış, bayilik ve destek iletişim kanalları." };

export default function ContactPage() {
  return (
    <div className="container-x py-14">
      <p className="label-mono">İletişim</p>
      <h1 className="mt-2 text-4xl font-extrabold tracking-tight sm:text-5xl">Bize ulaşın</h1>
      <p className="mt-3 max-w-xl text-muted">Sipariş, toptan fiyat listesi ve bayilik için aşağıdaki kanallardan yazın; iş günlerinde 2 saat içinde dönüş yapıyoruz.</p>
      <Reveal stagger={0.1} className="mt-10 grid gap-4 md:grid-cols-3">
        {[
          { Icon: MessageCircle, t: "WhatsApp", d: "Hızlı sipariş ve stok sorusu", v: "+90 5xx xxx xx xx", href: "https://wa.me/90" },
          { Icon: Mail, t: "E-posta", d: "Toptan & bayilik", v: "info@maxycell.com.tr", href: "mailto:info@maxycell.com.tr" },
          { Icon: Phone, t: "Telefon", d: "Hafta içi 09:00–18:00", v: "+90 2xx xxx xx xx", href: "tel:+90" },
        ].map(({ Icon, t, d, v, href }) => (
          <a key={t} href={href} className="card group p-6 transition hover:-translate-y-0.5 hover:border-blue-glow/60">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-blue-soft text-blue group-hover:bg-blue group-hover:text-white transition-colors"><Icon size={20} /></span>
            <p className="mt-4 font-bold">{t}</p>
            <p className="text-sm text-muted">{d}</p>
            <p className="mt-3 font-mono text-sm">{v}</p>
          </a>
        ))}
      </Reveal>
      <p className="mt-8 text-xs text-muted">İletişim bilgileri yer tutucudur; canlıya almadan önce güncellenmelidir.</p>
    </div>
  );
}
