"use client";
import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Loader2, MessageCircle } from "lucide-react";
import { DEALER_BUSINESS, DEALER_VOLUME, dealerWhatsAppText, validateDealer, type DealerErrors, type DealerInput } from "@/lib/dealer";
import { duration, ease } from "@/lib/motion";
import { PRIVACY_PATH } from "@/lib/legalCopy";

/** Same caps the server applies in validateDealer: what is typed is what is stored. */
const LIMIT = { name: 80, company: 100, phone: 30, email: 120, city: 60 } as const;

const empty: DealerInput & { website: string } = { name: "", company: "", phone: "", email: "", city: "", business: "", volume: "", note: "", consent: false, website: "" };

/** Dealer application. Validates as you submit, posts to /api/bayilik, and always leaves WhatsApp as a direct line. */
export function DealerForm({ whatsapp }: { whatsapp: string }) {
  const [v, setV] = useState(empty);
  const [errors, setErrors] = useState<DealerErrors>({});
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const value = e.target instanceof HTMLInputElement && e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setV((x) => ({ ...x, [k]: value }));
    setErrors((er) => ({ ...er, [k]: undefined }));
  };

  const wa = whatsapp ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(dealerWhatsAppText(v))}` : "";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state === "busy") return;
    const check = validateDealer(v);
    if (!check.ok) {
      setErrors(check.errors);
      document.getElementById(`dealer-${Object.keys(check.errors)[0]}`)?.focus();
      return;
    }
    setState("busy");
    try {
      const res = await fetch("/api/bayilik", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(v) });
      const data = await res.json().catch(() => ({}));
      if (res.status === 422 && data.errors) {
        setErrors(data.errors);
        setState("idle");
        return;
      }
      if (!res.ok) throw new Error(data.error ?? "Gönderilemedi");
      setState("done");
    } catch (err) {
      setMessage((err as Error).message);
      setState("error");
    }
  };

  const field = (id: keyof DealerInput, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label htmlFor={`dealer-${id}`} className="mb-1.5 block text-sm font-medium">{label}</label>
      <input id={`dealer-${id}`} className="input" value={v[id] as string} onChange={set(id)} aria-invalid={Boolean(errors[id])} aria-describedby={errors[id] ? `dealer-${id}-err` : undefined} maxLength={id in LIMIT ? LIMIT[id as keyof typeof LIMIT] : undefined} {...props} />
      {errors[id] && <p id={`dealer-${id}-err`} role="alert" className="mt-1 text-xs text-red">{errors[id]}</p>}
    </div>
  );

  const select = (id: "business" | "volume", label: string, options: readonly string[]) => (
    <div>
      <label htmlFor={`dealer-${id}`} className="mb-1.5 block text-sm font-medium">{label}</label>
      <select id={`dealer-${id}`} className="input" value={v[id]} onChange={set(id)} aria-invalid={Boolean(errors[id])} aria-describedby={errors[id] ? `dealer-${id}-err` : undefined}>
        <option value="">Seçin</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
      {errors[id] && <p id={`dealer-${id}-err`} role="alert" className="mt-1 text-xs text-red">{errors[id]}</p>}
    </div>
  );

  return (
    <div className="card p-6 sm:p-8" data-testid="dealer-form">
      <AnimatePresence mode="wait" initial={false}>
        {state === "done" ? (
          <motion.div key="done" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="py-8 text-center" role="status">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-green-soft text-green"><Check /></span>
            <p className="display mt-5 text-3xl">Başvurunuz alındı.</p>
            <p className="mx-auto mt-3 max-w-sm text-sm text-muted">En kısa sürede telefon ya da e-posta ile dönüş yapacağız. Daha hızlı yanıt için WhatsApp&apos;tan da yazabilirsiniz.</p>
            {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-primary mt-6"><MessageCircle size={18} /> WhatsApp&apos;tan yaz</a>}
          </motion.div>
        ) : (
          <motion.form key="form" onSubmit={submit} noValidate initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: duration.base, ease: ease.out }} className="space-y-4">
            <h2 className="text-xl font-bold">Bayilik başvurusu</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {field("name", "Ad Soyad", { autoComplete: "name" })}
              {field("company", "Firma / işletme adı", { autoComplete: "organization" })}
              {field("phone", "Telefon", { type: "tel", autoComplete: "tel", placeholder: "05xx xxx xx xx", inputMode: "tel" })}
              {field("email", "E-posta", { type: "email", autoComplete: "email", placeholder: "siz@ornek.com" })}
              {field("city", "Şehir", { autoComplete: "address-level1" })}
              {select("business", "İşletme türü", DEALER_BUSINESS)}
            </div>
            {select("volume", "Aylık tahmini alım", DEALER_VOLUME)}
            <div>
              <label htmlFor="dealer-note" className="mb-1.5 block text-sm font-medium">Notunuz <span className="font-normal text-muted">(isteğe bağlı)</span></label>
              <textarea id="dealer-note" rows={3} maxLength={800} className="input" value={v.note} onChange={set("note")} placeholder="Hangi modellerle ilgileniyorsunuz? Şu anki tedarikçiniz?" />
            </div>
            {/* Honeypot: hidden from people, filled by bots. */}
            <input type="text" name="website" value={v.website} onChange={set("website")} className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" />
            <div>
              <label className="flex items-start gap-3 text-sm text-ink-2">
                <input type="checkbox" checked={v.consent} onChange={set("consent")} className="mt-0.5 h-5 w-5 shrink-0 accent-blue" aria-invalid={Boolean(errors.consent)} id="dealer-consent" />
                <span><Link href={PRIVACY_PATH} className="underline underline-offset-2">KVKK Aydınlatma Metni</Link>&apos;ni okudum; bilgilerimin başvurum için işlenmesini kabul ediyorum.</span>
              </label>
              {errors.consent && <p role="alert" className="mt-1 text-xs text-red">{errors.consent}</p>}
            </div>
            {state === "error" && (
              <p role="alert" className="rounded-xl bg-red-soft p-3 text-sm text-red">
                {message} Dilerseniz doğrudan {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" className="font-semibold underline">WhatsApp&apos;tan yazın</a> : "bize ulaşın"}.
              </p>
            )}
            <button type="submit" disabled={state === "busy"} className="btn btn-primary w-full !py-4">
              {state === "busy" ? (<><Loader2 size={18} className="animate-spin" /> Gönderiliyor…</>) : "Başvuruyu Gönder"}
            </button>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}
