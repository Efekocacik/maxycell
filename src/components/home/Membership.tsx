"use client";
import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check } from "lucide-react";
import { duration, ease } from "@/lib/motion";

// A waitlist, not a member programme: no prices, shipping terms or services are promised here.
const perks = [
  "Yeni modeller ve sınırlı partiler için davet ve lansman bildirimleri",
  "Stoğa giren ürünler ve yeni koleksiyon haberleri",
  "Davetli etkinlik duyuruları",
];

/**
 * Maxycell Privé: invitation (waiting) list. Flat two-column panel, form swaps to a confirmation in place.
 * The commercial-message consent is its own unchecked tick-box, separate from the KVKK notice; the server rejects
 * a request without it. `optOutEmail` (the company e-mail, passed in by a server component because COMPANY_EMAIL
 * is not available in the browser) turns the withdrawal note into a mailto link; without it the note points to /iletisim.
 */
export function Membership({ optOutEmail }: { optOutEmail?: string } = {}) {
  const [form, setForm] = useState({ name: "", email: "", website: "" });
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state === "busy") return;
    if (!consent) {
      setMessage("Davet listesine katılmak için ticari elektronik ileti onayını işaretleyin.");
      setState("error");
      return;
    }
    setState("busy");
    try {
      const res = await fetch("/api/membership", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, consent: true }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gönderilemedi");
      setState("done");
    } catch (err) {
      setMessage((err as Error).message);
      setState("error");
    }
  };

  return (
    <section id="prive" className="scroll-mt-20 py-24 sm:py-32" aria-labelledby="prive-baslik">
      <div className="container-x">
        <motion.div initial={{ opacity: 0, y: 28 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-8% 0px" }} transition={{ duration: duration.slow, ease: ease.out }} className="grid gap-12 border-t border-ink pt-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-20">
          <div>
            <p className="label-mono">Davetli üyelik</p>
            <h2 id="prive-baslik" className="display mt-4 text-[clamp(2.6rem,6vw,5.5rem)]">Maxycell Privé</h2>
            <p className="mt-5 max-w-lg text-lg text-ink-2">Saatçiler, anahtarcılar, elektronik atölyeleri ve koleksiyonerler için davet listesi: yeni model ve lansman haberleri önce size gelsin.</p>
            <ul className="mt-8 space-y-3">
              {perks.map((p) => (
                <li key={p} className="flex items-start gap-3 text-ink-2">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ink text-white"><Check size={12} /></span>
                  {p}
                </li>
              ))}
            </ul>
          </div>

          <div className="card p-6 sm:p-8">
            <AnimatePresence mode="wait" initial={false}>
              {state === "done" ? (
                <motion.div key="done" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="py-10 text-center">
                  <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-green-soft text-green"><Check /></span>
                  <p className="display mt-5 text-3xl">Davetiniz alındı.</p>
                  <p className="mt-2 text-sm text-muted">Yeni model ve lansman duyurularını ileteceğiz.</p>
                </motion.div>
              ) : (
                <motion.form key="form" onSubmit={submit} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, y: -8 }} className="space-y-4" noValidate>
                  <p className="display text-2xl">Davet isteyin</p>
                  <div>
                    <label htmlFor="prive-name" className="mb-1.5 block text-sm font-medium">Ad Soyad</label>
                    <input id="prive-name" className="input" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} autoComplete="name" />
                  </div>
                  <div>
                    <label htmlFor="prive-email" className="mb-1.5 block text-sm font-medium">E-posta</label>
                    <input id="prive-email" type="email" className="input" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} autoComplete="email" placeholder="siz@ornek.com" required />
                  </div>
                  {/* Honeypot: hidden from people, filled by bots. */}
                  <input type="text" name="website" value={form.website} onChange={(e) => setForm((f) => ({ ...f, website: e.target.value }))} className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" />
                  <div>
                    <label htmlFor="prive-consent" className="flex cursor-pointer items-start gap-3 text-sm leading-snug text-ink-2">
                      <input id="prive-consent" type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-blue)]" required />
                      <span>Maxycell&apos;den davet, lansman ve yeni ürün haberleri içeren ticari elektronik iletiler almayı kabul ediyorum.</span>
                    </label>
                  </div>
                  {state === "error" && <p role="alert" className="text-sm text-red">{message}</p>}
                  <button type="submit" disabled={state === "busy"} className="btn btn-primary w-full !py-4">{state === "busy" ? "Gönderiliyor…" : "Davet İste"}</button>
                  <p className="text-center text-[11px] leading-relaxed text-muted">
                    Yalnızca davet ve lansman bildirimleri. Onayınızı dilediğiniz an geri alabilirsiniz:{" "}
                    {optOutEmail ? (
                      <a href={`mailto:${optOutEmail}?subject=${encodeURIComponent("Davet listesinden ayrılmak istiyorum")}`} className="underline underline-offset-2 hover:text-ink">bize yazın</a>
                    ) : (
                      <Link href="/iletisim" className="underline underline-offset-2 hover:text-ink">iletişim sayfasındaki adrese yazın</Link>
                    )}
                    . Bilgileriniz <Link href="/gizlilik-ve-kvkk" className="underline underline-offset-2 hover:text-ink">KVKK Aydınlatma Metni</Link> kapsamında işlenir.
                  </p>
                </motion.form>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
