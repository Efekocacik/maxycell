"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Banknote, CreditCard, Landmark, Loader2, Lock, ShieldCheck } from "lucide-react";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { duration, ease } from "@/lib/motion";
import { useCart, selectSubtotal } from "@/store/cart";
import { useToast } from "@/store/toast";
import { formatPrice } from "@/lib/format";
import { PAYMENT_METHODS, codFeeFor, shippingFor } from "@/lib/shipping";
import type { PaymentMethod } from "@/lib/types";
import { useHydrated } from "@/lib/useHydrated";
import { provincesForSelect } from "@/data/provinces";
import type { Quote } from "@/lib/types";
import { CardForm } from "@/components/checkout/CardForm";
import { validateCard, type CardInput } from "@/lib/card";
import { CardSecureVisual } from "./checkout/CardSecureVisual";
import { DeliveryNote } from "@/components/DeliveryTruck";

const icons = { cod: Banknote, cod_card: CreditCard, bacs: Landmark, card: ShieldCheck };

const cities = provincesForSelect();
type Availability = Record<PaymentMethod, boolean>;

type Field = "firstName" | "lastName" | "email" | "phone" | "line1" | "district" | "city" | "postcode" | "note" | "website";

type CardMode = "hosted" | "onsite" | "simulate" | "redirect" | "off";

export function CheckoutForm({ available, cardMode = "off", cardSingleLine = false, initialError }: { available: Availability; cardMode?: CardMode; /** Card payment on the store page works for one product line only. */ cardSingleLine?: boolean; initialError?: string }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const { items, clear } = useCart();
  const subtotal = useCart(selectSubtotal);
  const push = useToast((s) => s.push);
  const [payment, setPayment] = useState<PaymentMethod>(available.cod ? "cod" : available.card ? "card" : "bacs");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [card, setCard] = useState<CardInput>({ number: "", holder: "", month: "", year: "", cvv: "" });
  const [cardErrors, setCardErrors] = useState<Partial<Record<keyof CardInput, string>>>({});
  const onsiteCard = payment === "card" && (cardMode === "onsite" || cardMode === "simulate");
  const cardBlocked = payment === "card" && cardSingleLine && items.length > 1;
  const [form, setForm] = useState<Record<Field, string>>({ firstName: "", lastName: "", email: "", phone: "", line1: "", district: "", city: "", postcode: "", note: "", website: "" });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  const [consentError, setConsentError] = useState(false);

  const shipping = quote ? quote.shipping : shippingFor(subtotal);
  const codFee = quote ? quote.fees : codFeeFor(payment);
  const total = quote ? quote.total : subtotal + shipping + codFee;

  useEffect(() => {
    if (hydrated && items.length === 0 && !busy) router.replace("/sepet");
  }, [hydrated, items.length, busy, router]);

  // Authoritative totals from the server (remote store rates when connected).
  const city = form.city, district = form.district, postcode = form.postcode;
  useEffect(() => {
    if (!hydrated || items.length === 0) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch("/api/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ctrl.signal,
          body: JSON.stringify({ lines: items.map((i) => ({ sku: i.product.sku, quantity: i.quantity })), payment, city, district, postcode }),
        });
        if (res.ok) setQuote((await res.json()).quote as Quote);
      } catch {
        /* keep local estimate */
      }
    }, 350);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [hydrated, items, payment, city, district, postcode]);

  useEffect(() => {
    if (initialError === "odeme") push({ title: "Kart ödemesi tamamlanamadı", description: "Başka bir kart deneyin ya da kapıda ödeme seçin.", tone: "red" });
    if (initialError === "token") push({ title: "Ödeme oturumu bulunamadı", tone: "red" });
  }, [initialError, push]);

  const set = (k: Field) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setErrors((er) => ({ ...er, [k]: undefined }));
  };

  const validate = () => {
    const er: Partial<Record<Field, string>> = {};
    if (form.firstName.trim().length < 2) er.firstName = "Adınızı girin";
    if (form.lastName.trim().length < 2) er.lastName = "Soyadınızı girin";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) er.email = "Geçerli bir e-posta girin";
    if (form.phone.replace(/\D/g, "").length < 10) er.phone = "Geçerli bir telefon girin";
    if (form.line1.trim().length < 10) er.line1 = "Mahalle, sokak, bina ve daire bilgisini yazın";
    if (!form.district.trim()) er.district = "İlçe girin";
    if (!form.city) er.city = "İl seçin";
    setErrors(er);
    return Object.keys(er).length === 0;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) {
      push({ title: "Eksik bilgiler var", description: "İşaretli alanları kontrol edin.", tone: "red" });
      return;
    }
    if (!consent) {
      setConsentError(true);
      push({ title: "Sözleşmeyi onaylayın", description: "Mesafeli satış sözleşmesini kabul etmeniz gerekiyor.", tone: "red" });
      return;
    }
    if (onsiteCard) {
      const ce = validateCard(card);
      setCardErrors(ce);
      if (Object.keys(ce).length) {
        push({ title: "Kart bilgilerini kontrol edin", tone: "red" });
        return;
      }
    }
    setBusy(true);
    try {
      const endpoint = onsiteCard ? "/api/payments/iyzico/card" : payment === "card" && cardMode === "hosted" ? "/api/payments/iyzico/init" : "/api/orders";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          website: form.website,
          consent,
          customer: { firstName: form.firstName, lastName: form.lastName, email: form.email, phone: form.phone },
          address: { line1: form.line1, district: form.district, city: form.city, postcode: form.postcode, note: form.note },
          payment,
          lines: items.map((i) => ({ sku: i.product.sku, quantity: i.quantity })),
          ...(onsiteCard ? { card } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.errors) setErrors(data.errors);
        if (data.cardErrors) setCardErrors(data.cardErrors);
        throw new Error(data.error ?? "Sipariş oluşturulamadı");
      }
      if (data.threeDSHtml) {
        // Bank 3D Secure page. The cart stays until the payment is confirmed (cleared on /siparis).
        document.open();
        document.write(data.threeDSHtml as string);
        document.close();
        return;
      }
      if (data.paymentPageUrl && /^https?:\/\//i.test(data.paymentPageUrl)) {
        window.location.assign(data.paymentPageUrl);
        return;
      }
      clear();
      router.push(`/siparis/${data.order.id}`);
    } catch (err) {
      push({ title: "Sipariş gönderilemedi", description: (err as Error).message, tone: "red" });
      setBusy(false);
    }
  };

  if (!hydrated) return <div className="container-x py-14 min-h-[60vh]" />;

  const field = (k: Field, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label htmlFor={`f-${k}`} className="mb-1.5 block text-sm font-medium">{label}</label>
      <input id={`f-${k}`} className="input" value={form[k]} onChange={set(k)} aria-invalid={Boolean(errors[k])} aria-describedby={errors[k] ? `e-${k}` : undefined} {...props} />
      {errors[k] && <span id={`e-${k}`} role="alert" className="mt-1 block text-xs text-red">{errors[k]}</span>}
    </div>
  );

  return (
    <div className="container-x py-10 sm:py-14">
      <p className="label-mono">Ödeme</p>
      <h1 className="mt-3 text-4xl font-medium tracking-tight sm:text-5xl">Siparişi tamamla</h1>

      <form onSubmit={submit} noValidate className="mt-8 grid gap-8 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <section className="card p-6">
            <h2 className="text-lg font-bold">1 · İletişim</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {field("firstName", "Ad", { autoComplete: "given-name" })}
              {field("lastName", "Soyad", { autoComplete: "family-name" })}
              {field("email", "E-posta", { type: "email", autoComplete: "email", placeholder: "ornek@eposta.com" })}
              {field("phone", "Telefon", { type: "tel", autoComplete: "tel", placeholder: "05xx xxx xx xx" })}
            </div>
          </section>

          <section className="card p-6">
            <h2 className="text-lg font-bold">2 · Teslimat adresi</h2>
            <div className="mt-4 grid gap-4">
              {field("line1", "Açık adres", { autoComplete: "street-address", placeholder: "Mahalle, sokak, bina no, daire" })}
              <div className="grid gap-4 sm:grid-cols-3">
                {field("district", "İlçe", { autoComplete: "address-level2" })}
                <div>
                  <label htmlFor="f-city" className="mb-1.5 block text-sm font-medium">İl</label>
                  <select id="f-city" className="input" value={form.city} onChange={set("city")} aria-invalid={Boolean(errors.city)} aria-describedby={errors.city ? "e-city" : undefined} autoComplete="address-level1">
                    <option value="">Seçin</option>
                    {cities.map((c) => <option key={c.code} value={c.name}>{c.name}</option>)}
                  </select>
                  {errors.city && <span id="e-city" role="alert" className="mt-1 block text-xs text-red">{errors.city}</span>}
                </div>
                {field("postcode", "Posta kodu (isteğe bağlı)", { inputMode: "numeric", autoComplete: "postal-code" })}
              </div>
              {/* Honeypot: hidden from people, filled by bots. */}
              <input type="text" name="website" value={form.website} onChange={set("website")} className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" />
              <div>
                <label htmlFor="f-note" className="mb-1.5 block text-sm font-medium">Sipariş notu (isteğe bağlı)</label>
                <textarea id="f-note" className="input min-h-20" value={form.note} onChange={set("note")} placeholder="Kurye için not, teslimat saati vb." />
              </div>
            </div>
          </section>

          <section className="card p-6">
            <h2 className="text-lg font-bold">3 · Ödeme yöntemi</h2>
            <div className="mt-4 grid gap-3" role="radiogroup" aria-label="Ödeme yöntemi">
              {PAYMENT_METHODS.map((m) => {
                const Icon = icons[m.id];
                const active = payment === m.id;
                const disabled = !available[m.id];
                return (
                  <button type="button" key={m.id} role="radio" aria-checked={active} aria-disabled={disabled} data-active={active} disabled={disabled} onClick={() => setPayment(m.id)} className="pay-option flex items-center gap-4 p-4 text-left disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0">
                    <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl transition-colors ${active ? "bg-blue text-white" : "bg-blue-soft text-blue-glow"}`}><Icon size={20} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 font-semibold">{m.title}{active && <span className="status-dot" />}{disabled && <span className="chip">Yakında</span>}</span>
                      <span className="block text-sm text-muted">{m.description}</span>
                    </span>
                    <span className="shrink-0 text-sm font-mono">{m.fee && !quote ? `+${formatPrice(m.fee)}` : quote && quote.fees > 0 && (m.id === "cod" || m.id === "cod_card") ? `+${formatPrice(quote.fees)}` : "Ücretsiz"}</span>
                  </button>
                );
              })}
            </div>
            {onsiteCard && (
              <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: duration.base, ease: ease.out }} className="mt-6 pt-8">
                <CardForm value={card} onChange={(c) => { setCard(c); setCardErrors({}); }} errors={cardErrors} testMode={cardMode === "simulate"} />
              </motion.div>
            )}
            {cardBlocked && (
              <p role="alert" className="mt-6 rounded-2xl bg-surface-2 p-5 text-sm text-ink-2" data-testid="card-single-line">
                <b className="text-ink">Kartlı ödeme şu an tek çeşit ürünle yapılabiliyor.</b> Sepetinizde {items.length} farklı ürün var. Kapıda ödemeyi seçebilir ya da ürünleri ayrı sipariş verebilirsiniz.
              </p>
            )}
            {payment === "card" && (cardMode === "redirect" || cardMode === "hosted") && !cardBlocked && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: duration.base, ease: ease.out }} className="mt-6 rounded-2xl bg-surface-2 p-5 sm:p-6" data-testid="card-redirect-note">
                <CardSecureVisual amount={formatPrice(total)} />
                <p className="mt-6 flex items-start gap-3 text-sm text-ink-2">
                  <ShieldCheck size={18} className="mt-0.5 shrink-0 text-blue" />
                  <span>
                    <b className="text-ink">iyzico güvenli ödeme sayfası.</b> Kart bilgilerinizi bu sayfada girmezsiniz. &quot;Güvenli Ödemeye Geç&quot; dediğinizde iyzico&apos;nun ödeme sayfasına yönlendirilirsiniz. Ödeme bankanızda 3D Secure ile onaylanır, taksit seçenekleri orada görünür. {cardMode === "hosted" ? "Ödeme bitince sipariş onayınızla birlikte sitemize dönersiniz." : "Ödeme sayfası iş ortağımızın mağazasında açılır; ödeme sonrası sipariş onayınız orada görünür."}
                  </span>
                </p>
              </motion.div>
            )}
            <p className="mt-4 flex items-center gap-2 text-xs text-muted"><Lock size={14} /> {onsiteCard ? "Kart bilgileri şifreli bağlantıyla doğrudan bankaya iletilir, sitede saklanmaz; 3D Secure ile onaylanır." : payment === "card" ? "Kart bilgileriniz bu sitede girilmez ve saklanmaz; ödeme iyzico'nun güvenli sayfasında alınır." : "Kart bilgileriniz sitede saklanmaz; kapıda ödeme kuryenin POS cihazı ile yapılır."}</p>
          </section>
        </div>

        <aside className="card h-fit p-6 lg:sticky lg:top-24">
          <h2 className="text-lg font-bold">Sipariş özeti</h2>
          <DeliveryNote className="mt-4" />
          <ul className="mt-4 divide-y divide-line">
            {items.map((i) => (
              <li key={i.product.sku} className="flex items-center gap-3 py-3">
                <span className="relative h-14 w-12 shrink-0 overflow-hidden rounded-lg bg-surface-2">
                  <Image src={i.product.images.front.replace("-lg", "-sm")} alt="" fill sizes="48px" className="object-contain p-1" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{i.product.model} · {i.product.packSize}&apos;li</span>
                  <span className="block text-xs text-muted">{i.quantity} × {formatPrice(i.product.price)}</span>
                </span>
                <span className="font-semibold tabular-nums">{formatPrice(i.product.price * i.quantity)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Ara toplam</dt><dd>{formatPrice(subtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">{quote?.shippingLabel ?? "Kargo"}</dt><dd>{shipping === 0 ? "Ücretsiz" : formatPrice(shipping)}</dd></div>
            {codFee > 0 && <div className="flex justify-between"><dt className="text-muted">{quote?.source === "store-api" ? "Ek ücretler" : "Kapıda ödeme bedeli"}</dt><dd>{formatPrice(codFee)}</dd></div>}
            <div className="flex justify-between border-t border-line pt-3 text-base"><dt className="font-semibold">Toplam</dt><dd className="text-2xl font-bold tabular-nums"><AnimatedNumber value={total} /></dd></div>
          </dl>
          <div className="mt-5">
            <label className="flex cursor-pointer items-start gap-3 text-sm leading-snug text-ink-2">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => { setConsent(e.target.checked); setConsentError(false); }}
                aria-invalid={consentError}
                aria-describedby={consentError ? "consent-err" : undefined}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[#1567e6]"
              />
              <span>
                <Link href="/mesafeli-satis-sozlesmesi" target="_blank" className="underline hover:text-blue">Mesafeli Satış Sözleşmesi</Link>&apos;ni ve{" "}
                <Link href="/gizlilik-ve-kvkk" target="_blank" className="underline hover:text-blue">KVKK Aydınlatma Metni</Link>&apos;ni okudum, kabul ediyorum.
              </span>
            </label>
            {consentError && <span id="consent-err" role="alert" className="mt-2 block text-xs text-red">Devam etmek için sözleşmeyi onaylayın.</span>}
          </div>
          <button type="submit" disabled={busy || cardBlocked} className="btn btn-primary btn-pulse mt-5 w-full !py-4">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={busy ? "busy" : "idle"} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: duration.micro }} className="inline-flex items-center gap-2">
                {busy ? (<><Loader2 size={18} className="animate-spin" /> İşleniyor…</>) : onsiteCard ? (cardMode === "simulate" ? `TEST Öde · ${formatPrice(total)}` : `Güvenli Öde · ${formatPrice(total)}`) : payment === "card" ? "Güvenli Ödemeye Geç" : "Siparişi Onayla"}
              </motion.span>
            </AnimatePresence>
          </button>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-muted"><ShieldCheck size={14} /> Ödemeniz şifreli bağlantıyla işlenir.</p>
        </aside>
      </form>
    </div>
  );
}
