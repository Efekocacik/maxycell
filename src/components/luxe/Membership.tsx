"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Crown, Sparkles } from "lucide-react";
import { GlassCard } from "./GlassCard";

const perks = [
  "Yeni modellere ve sınırlı partilere öncelikli erişim",
  "Üyelere özel koli fiyatı ve ücretsiz kargo",
  "Cihazınıza doğru pili seçen kişisel danışman",
  "Davetli lansmanlar ve New York'tan ilk haberler",
];

/** Exclusive membership CTA: "Maxycell Privé". */
export function Membership() {
  const [form, setForm] = useState({ name: "", email: "", website: "" });
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state === "busy") return;
    setState("busy");
    try {
      const res = await fetch("/api/membership", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gönderilemedi");
      setState("done");
    } catch (err) {
      setMessage((err as Error).message);
      setState("error");
    }
  };

  return (
    <section id="prive" className="relative scroll-mt-20 py-24 sm:py-32" aria-labelledby="prive-baslik">
      <div className="container-x">
        <GlassCard className="overflow-hidden p-6 sm:p-10 lg:p-14">
          <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[radial-gradient(closest-side,rgba(212,179,106,0.35),transparent)] blur-2xl" />
          <div className="relative grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
            <div>
              <p className="eyebrow flex items-center gap-2"><Crown size={14} className="text-gold-2" /> Davetli üyelik</p>
              <h2 id="prive-baslik" className="serif mt-4 text-4xl font-medium leading-tight text-white sm:text-6xl">
                Maxycell <span className="text-gold italic">Privé</span>
              </h2>
              <p className="mt-5 max-w-lg text-white/65">
                Herkese açık değil; seçici olanlara açık. Saatçiler, anahtarcılar, elektronik atölyeleri ve
                koleksiyonerler için sınırlı sayıda üyelik.
              </p>
              <ul className="mt-7 space-y-3">
                {perks.map((p) => (
                  <li key={p} className="flex items-start gap-3 text-sm text-white/80">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-gold/20 text-gold-2"><Check size={12} /></span>
                    {p}
                  </li>
                ))}
              </ul>
            </div>

            <GlassCard soft className="p-6 sm:p-8">
              <AnimatePresence mode="wait" initial={false}>
                {state === "done" ? (
                  <motion.div key="done" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="py-6 text-center">
                    <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-gold/20 text-gold-2"><Sparkles /></span>
                    <p className="serif mt-5 text-3xl text-white">Davetiniz alındı.</p>
                    <p className="mt-2 text-sm text-white/60">Sınırlı kontenjan açıldığında ilk siz haber alacaksınız.</p>
                  </motion.div>
                ) : (
                  <motion.form key="form" onSubmit={submit} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, y: -8 }} className="space-y-4" noValidate>
                    <p className="serif text-2xl text-white">Davet isteyin</p>
                    <div>
                      <label htmlFor="prive-name" className="mb-1.5 block text-xs font-mono uppercase tracking-[0.18em] text-white/55">Ad Soyad</label>
                      <input id="prive-name" className="input !border-white/15 !bg-white/5 !text-white placeholder:!text-white/35" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} autoComplete="name" />
                    </div>
                    <div>
                      <label htmlFor="prive-email" className="mb-1.5 block text-xs font-mono uppercase tracking-[0.18em] text-white/55">E-posta</label>
                      <input id="prive-email" type="email" className="input !border-white/15 !bg-white/5 !text-white placeholder:!text-white/35" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} autoComplete="email" placeholder="siz@ornek.com" required />
                    </div>
                    {/* Honeypot: hidden from people, filled by bots. */}
                    <input type="text" name="website" value={form.website} onChange={(e) => setForm((f) => ({ ...f, website: e.target.value }))} className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" />
                    {state === "error" && <p role="alert" className="text-sm text-red">{message}</p>}
                    <button type="submit" disabled={state === "busy"} className="btn btn-primary w-full !py-4">
                      {state === "busy" ? "Gönderiliyor…" : "Davet İste"}
                    </button>
                    <p className="text-center text-[11px] text-white/40">Yalnızca davet ve lansman bildirimleri. Dilediğiniz an ayrılabilirsiniz.</p>
                  </motion.form>
                )}
              </AnimatePresence>
            </GlassCard>
          </div>
        </GlassCard>
      </div>
    </section>
  );
}
