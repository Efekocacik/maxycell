"use client";
import type { ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, KeyRound, Moon, Palette, Store, Sun, UserRound, Warehouse } from "lucide-react";
import { PANEL_ACCENTS, type PanelAccent, type PanelTheme } from "@/lib/adminUi";
import { Avatar, Card, CardTitle, ViewHead, E_OUT, usePanel } from "@/components/ui/fernly-project-dashboard";

function Choice({ on, onClick, children, swatch, icon }: { on: boolean; onClick: () => void; children: ReactNode; swatch?: string; icon?: ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onClick}
      className={`fy-focus inline-flex h-11 items-center gap-2.5 rounded-full pl-2 pr-4 text-[14.5px] font-medium transition-[background-color,box-shadow,color] duration-300 focus-visible:shadow-[0_0_0_3px_var(--card),0_0_0_5px_var(--fy-600)] ${
        on ? "bg-[var(--fy-soft)] text-foreground shadow-[inset_0_0_0_2px_var(--fy-600)]" : "bg-panel text-muted-foreground shadow-[inset_0_0_0_1.5px_var(--border)] hover:text-foreground"
      }`}
    >
      {swatch ? (
        <span className="relative grid h-7 w-7 flex-none place-items-center rounded-full text-white" style={{ background: swatch }}>
          <AnimatePresence initial={false}>
            {on ? (
              <motion.span key="c" initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.7 }} transition={{ duration: 0.35, ease: E_OUT }} className="grid">
                <Check className="h-4 w-4" strokeWidth={2.6} aria-hidden="true" />
              </motion.span>
            ) : null}
          </AnimatePresence>
        </span>
      ) : (
        <span className={`grid h-7 w-7 flex-none place-items-center rounded-full ${on ? "fy-primary" : "bg-card"}`}>{icon}</span>
      )}
      {children}
    </button>
  );
}

const Row = ({ icon, k, v, tone }: { icon: ReactNode; k: string; v: string; tone: "ok" | "warn" | "off" }) => (
  <li className="flex items-start gap-3 py-3 first:pt-1 last:pb-1">
    <span aria-hidden="true" className="mt-0.5 grid h-9 w-9 flex-none place-items-center rounded-full bg-[var(--fy-soft)] text-[var(--fy-text)]">
      {icon}
    </span>
    <span className="min-w-0 flex-1">
      <span className="block text-[15px] font-semibold">{k}</span>
      <span className="mt-0.5 block text-[13.5px] text-muted-foreground">{v}</span>
    </span>
    <span className={`mt-1 h-2.5 w-2.5 flex-none rounded-full ${tone === "ok" ? "bg-[var(--fy-600)]" : tone === "warn" ? "bg-[#d68c14]" : "bg-[var(--fy-hatch)]"}`} aria-label={tone === "ok" ? "tamam" : tone === "warn" ? "dikkat" : "kapalı"} />
  </li>
);

export interface SettingsFacts {
  email: string;
  storeLive: boolean;
  storeHost?: string;
  keyConfigured: boolean;
  keyRead: string;
  write: boolean;
  /** Sentos: "off" = not set up, "on" = connected, "warn" = set up but refused / unreachable. */
  sentos?: "off" | "on" | "warn";
}

export default function SettingsView({ facts, logout, importer, sentos }: { facts: SettingsFacts; logout: ReactNode; importer?: ReactNode; sentos?: ReactNode }) {
  const { theme, setTheme, accent, setAccent, say } = usePanel();
  const pickTheme = (t: PanelTheme) => {
    setTheme(t);
    say(t === "dark" ? "Koyu tema" : "Açık tema");
  };
  const pickAccent = (a: PanelAccent) => {
    setAccent(a);
    say(`Renk: ${PANEL_ACCENTS.find((x) => x.id === a)?.label}`);
  };
  return (
    <>
      <ViewHead title="Ayarlar" sub="Görünüm bu tarayıcıda saklanır; bağlantılar sunucunun ayar dosyasından okunur." />
      <div className="fy-set">
        <Card label="Görünüm">
          <div className="flex items-center gap-3">
            <Palette className="h-5 w-5 text-[var(--fy-text)]" aria-hidden="true" />
            <CardTitle>Görünüm</CardTitle>
          </div>
          <p className="mt-5 text-[13.5px] font-semibold text-muted-foreground">Tema</p>
          <div role="radiogroup" aria-label="Tema" className="mt-3 flex flex-wrap gap-2.5">
            <Choice on={theme === "light"} onClick={() => pickTheme("light")} icon={<Sun className="h-4 w-4" aria-hidden="true" />}>
              Açık
            </Choice>
            <Choice on={theme === "dark"} onClick={() => pickTheme("dark")} icon={<Moon className="h-4 w-4" aria-hidden="true" />}>
              Koyu
            </Choice>
          </div>
          <p className="mt-6 text-[13.5px] font-semibold text-muted-foreground">Renk</p>
          <div role="radiogroup" aria-label="Renk" className="mt-3 flex flex-wrap gap-2.5">
            {PANEL_ACCENTS.map((a) => (
              <Choice key={a.id} on={accent === a.id} onClick={() => pickAccent(a.id)} swatch={a.hex}>
                {a.label}
              </Choice>
            ))}
          </div>
        </Card>

        <Card label="Hesap">
          <div className="flex items-center gap-4">
            <Avatar name={facts.email} size={56} />
            <div className="min-w-0">
              <CardTitle>Hesap</CardTitle>
              <p className="mt-0.5 truncate text-[14px] text-muted-foreground">{facts.email}</p>
            </div>
          </div>
          <p className="mt-4 text-[13.5px] text-muted-foreground">
            Oturum 12 saat sürer. Yeni yönetici eklemek ya da şifre değiştirmek için <code className="rounded bg-panel px-1">npm run admin:sifre</code> ile yeni satır üretilip sunucudaki
            ayar dosyasına (<code className="rounded bg-panel px-1">ADMIN_USERS</code>) eklenir.
          </p>
          <div className="mt-5">{logout}</div>
        </Card>

        <Card label="Bağlantılar" className="md:col-span-2">
          <div className="flex items-center gap-3">
            <UserRound className="h-5 w-5 text-[var(--fy-text)]" aria-hidden="true" />
            <CardTitle>Bağlantılar</CardTitle>
          </div>
          <ul className="mt-2 divide-y divide-[var(--border)]">
            <Row
              icon={<Store className="h-4 w-4" aria-hidden="true" />}
              k={`Mağaza (${facts.storeHost ?? "ayarsız"})`}
              v={facts.storeLive ? "Fiyat ve stok mağazadan okunuyor; siparişler mağazada oluşuyor." : "Mağazaya şu an ulaşılamıyor."}
              tone={facts.storeLive ? "ok" : "warn"}
            />
            <Row
              icon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
              k="Panel anahtarı (WOO_ADMIN_KEY)"
              v={
                !facts.keyConfigured
                  ? "Tanımlı değil: durumlar sipariş anındaki kayıttan, işlem butonları kapalı (kurulum: docs/yonetim.md)."
                  : facts.keyRead === "denied"
                    ? "Mağaza anahtarı reddetti: teknokalite'de anahtarı kontrol edin."
                    : facts.write
                      ? "Okuma ve yazma açık: durumlar güncel, butonlar çalışır."
                      : "Okuma açık: durumlar güncel; butonlar için Okuma/Yazma anahtarı ve WOO_ADMIN_WRITE=1."
              }
              tone={!facts.keyConfigured ? "off" : facts.keyRead === "denied" ? "warn" : "ok"}
            />
            <Row
              icon={<Warehouse className="h-4 w-4" aria-hidden="true" />}
              k="Sentos"
              v={
                facts.sentos === "on"
                  ? "API bağlı: siparişlerin Sentos'a gönderimi aşağıdaki Sentos kartında."
                  : facts.sentos === "warn"
                    ? "API bilgileri var ama Sentos kabul etmedi ya da ulaşılamıyor (aşağıdaki Sentos kartı)."
                    : "API bağlı değil: fiyat ve stok Sentos → teknokalite → site yoluyla gelir (Veri akışı sayfası)."
              }
              tone={facts.sentos === "on" ? "ok" : facts.sentos === "warn" ? "warn" : "off"}
            />
          </ul>
        </Card>
        {importer}
        {sentos}
      </div>
    </>
  );
}
