"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Banknote, CreditCard, Info, Landmark, Loader2, Lock, ShieldCheck, TriangleAlert } from "lucide-react";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { duration, ease } from "@/lib/motion";
import { useCart, selectSubtotal } from "@/store/cart";
import { useToast } from "@/store/toast";
import { formatPrice } from "@/lib/format";
import { DISPATCH_LIMIT, PAYMENT_METHODS, codFeeFor, shippingFor } from "@/lib/shipping";
import type { PaymentMethod } from "@/lib/types";
import { useHydrated } from "@/lib/useHydrated";
import { provincesForSelect } from "@/data/provinces";
import type { Quote } from "@/lib/types";
import { CardForm } from "@/components/checkout/CardForm";
import { validateCard, type CardInput } from "@/lib/card";
import { CardSecureVisual } from "./checkout/CardSecureVisual";
import { DeliveryNote } from "@/components/DeliveryTruck";
import { PaymentLogos } from "@/components/PaymentLogos";
import { CONTRACT_PATH, CONTRACT_TITLE, PRIVACY_PATH, PRIVACY_TITLE } from "@/lib/legalCopy";
import { MAX_EMAIL, toGsm } from "@/lib/validate";
import { clearDraft, loadDraft, saveDraft } from "@/lib/checkoutDraft";
import { parseUnavailable, reasonText } from "@/lib/checkoutNotices";
import type { Unavailable } from "@/lib/availability";

const icons = { cod: Banknote, cod_card: CreditCard, bacs: Landmark, card: ShieldCheck };

const cities = provincesForSelect();
type Availability = Record<PaymentMethod, boolean>;

type Field = "firstName" | "lastName" | "email" | "phone" | "line1" | "district" | "city" | "postcode" | "note" | "website";

/** Order in which a failed check moves the keyboard focus to the first wrong field. */
const FIELD_ORDER: Field[] = ["firstName", "lastName", "email", "phone", "line1", "district", "city", "postcode"];

const EMPTY_FORM: Record<Field, string> = { firstName: "", lastName: "", email: "", phone: "", line1: "", district: "", city: "", postcode: "", note: "", website: "" };

type CardMode = "hosted" | "onsite" | "simulate" | "redirect" | "off";

/** Where the payment callbacks send the customer back to: the saved form is restored only after these. */
const RESTORE_AFTER = ["odeme", "dogrulanamadi"];

const PRICES_CHANGED = "Fiyatlar güncellendi, lütfen sepeti yenileyip tekrar deneyin.";

function Notice({ tone = "red", title, children, ...rest }: { tone?: "red" | "blue"; title: string; children?: React.ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  const Icon = tone === "red" ? TriangleAlert : Info;
  return (
    <div role="alert" className={`mt-6 flex items-start gap-3 rounded-2xl p-4 text-sm leading-snug sm:p-5 ${tone === "red" ? "bg-red-soft" : "bg-blue-soft"}`} {...rest}>
      <Icon size={18} className={`mt-0.5 shrink-0 ${tone === "red" ? "text-red" : "text-blue"}`} aria-hidden="true" />
      <div className="min-w-0 flex-1 text-ink-2">
        <b className="text-ink">{title}</b>
        {children}
      </div>
    </div>
  );
}

/** Placeholder shown until the persisted cart is read, with roughly the real form's height so the footer does not jump. */
function CheckoutSkeleton() {
  const block = "card animate-pulse bg-surface";
  return (
    <div className="container-x py-10 sm:py-14" aria-busy="true">
      <p className="label-mono">Ödeme</p>
      <h1 className="mt-3 text-4xl font-medium tracking-tight sm:text-5xl">Siparişi tamamla</h1>
      <p className="sr-only" role="status">Ödeme sayfası yükleniyor</p>
      <div className="mt-8 grid gap-8 lg:grid-cols-[1.5fr_1fr]" aria-hidden="true">
        <div className="space-y-6">
          <div className={`${block} h-[28rem] sm:h-[16.5rem]`} />
          <div className={`${block} h-[36rem] sm:h-[24.5rem]`} />
          <div className={`${block} h-[45rem] sm:h-[34.5rem]`} />
        </div>
        <div className={`${block} h-[45rem] lg:h-[38.5rem]`} />
      </div>
    </div>
  );
}

export function CheckoutForm({
  available,
  cardMode = "off",
  cardSingleLine = false,
  initialError,
  sellerLine = null,
}: {
  available: Availability;
  cardMode?: CardMode;
  /** Card payment on the store page works for one product line only. */
  cardSingleLine?: boolean;
  initialError?: string;
  /** "Unvan, VKN x" from src/data/company.ts (server data); null while the company details are still placeholders. */
  sellerLine?: string | null;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const { items, clear } = useCart();
  const subtotal = useCart(selectSubtotal);
  const push = useToast((s) => s.push);
  // Back from a failed card payment the form comes back filled (read once; the page only renders it after the cart
  // has hydrated, so server and first client render still agree).
  const [saved] = useState(() => (initialError && RESTORE_AFTER.includes(initialError) ? loadDraft() : null));
  const [payment, setPayment] = useState<PaymentMethod>(() =>
    saved?.payment && available[saved.payment] ? saved.payment : available.cod ? "cod" : available.card ? "card" : "bacs",
  );
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteTick, setQuoteTick] = useState(0);
  const [card, setCard] = useState<CardInput>({ number: "", holder: "", month: "", year: "", cvv: "" });
  const [cardErrors, setCardErrors] = useState<Partial<Record<keyof CardInput, string>>>({});
  const onsiteCard = payment === "card" && (cardMode === "onsite" || cardMode === "simulate");
  const cardBlocked = payment === "card" && cardSingleLine && items.length > 1;
  const [form, setForm] = useState<Record<Field, string>>(() => ({ ...EMPTY_FORM, ...saved?.form }));
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  const [consentError, setConsentError] = useState(false);
  // Lines the shop cannot sell as asked (409 from quote / order / payment start) and the "prices changed" prompt.
  const [unavailable, setUnavailable] = useState<Unavailable[]>([]);
  const [stale, setStale] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [conflictTick, setConflictTick] = useState(0);
  // Who raised the current flags. A later good quote lifts the ones it raised itself, but never the answer to a
  // placed order: that one stays until the customer updates the cart.
  const flaggedBy = useRef<"quote" | "order">("quote");
  const conflictRef = useRef<HTMLDivElement>(null);

  const shipping = quote ? quote.shipping : shippingFor(subtotal);
  const codFee = quote ? quote.fees : codFeeFor(payment);
  const total = quote ? quote.total : subtotal + shipping + codFee;
  const emptyCart = hydrated && items.length === 0 && !busy;

  useEffect(() => {
    if (emptyCart) router.replace("/sepet");
  }, [emptyCart, router]);

  // The saved form is only for the way back from a payment; anything else starts clean and drops what was left.
  useEffect(() => {
    if (!saved) clearDraft();
  }, [saved]);
  useEffect(() => {
    if (!hydrated) return;
    saveDraft({ form, payment });
  }, [hydrated, form, payment]);

  // Leaving for the payment page and coming back with the browser's back button restores this page from cache.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setBusy(false);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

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
        if (res.ok) {
          setQuote((await res.json()).quote as Quote);
          if (flaggedBy.current === "quote") setUnavailable([]);
        } else if (res.status === 409) {
          // A line is no longer sold as asked: say so before the customer fills in the rest.
          const list = parseUnavailable((await res.json().catch(() => ({}))).unavailable);
          if (list.length) {
            flaggedBy.current = "quote";
            setUnavailable(list);
          }
        }
      } catch {
        /* keep local estimate */
      }
    }, 350);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [hydrated, items, payment, city, district, postcode, quoteTick]);

  // A conflict found while placing the order scrolls its message into view and moves the focus there.
  useEffect(() => {
    if (conflictTick) conflictRef.current?.focus();
  }, [conflictTick]);

  const set = (k: Field) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setErrors((er) => ({ ...er, [k]: undefined }));
  };

  const validate = () => {
    const er: Partial<Record<Field, string>> = {};
    if (form.firstName.trim().length < 2) er.firstName = "Adınızı girin";
    if (form.lastName.trim().length < 2) er.lastName = "Soyadınızı girin";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) er.email = "Geçerli bir e-posta girin";
    else if (form.email.length > MAX_EMAIL) er.email = `E-posta en fazla ${MAX_EMAIL} karakter olabilir`;
    const digits = form.phone.replace(/\D/g, "").length;
    if (digits < 10 || digits > 13) er.phone = "Geçerli bir telefon girin";
    // Same rule as the server: the bank's 3D Secure step needs a reachable mobile number.
    else if (payment === "card" && !toGsm(form.phone)) er.phone = "Kartlı ödeme için geçerli bir cep telefonu girin (05XX XXX XX XX)";
    if (form.line1.trim().length < 10) er.line1 = "Mahalle, sokak, bina ve daire bilgisini yazın";
    if (!form.district.trim()) er.district = "İlçe girin";
    if (!form.city) er.city = "İl seçin";
    if (form.postcode && !/^\d{5}$/.test(form.postcode)) er.postcode = "Posta kodu 5 haneli olmalı";
    setErrors(er);
    return er;
  };

  const focusFirstWrong = (er: Partial<Record<Field, string>>) => {
    const first = FIELD_ORDER.find((k) => er[k]);
    if (first) document.getElementById(`f-${first}`)?.focus();
  };

  /** 409 from the order / payment start: either lines to fix or a price change. */
  const showConflict = (data: { error?: unknown; unavailable?: unknown }) => {
    const list = parseUnavailable(data.unavailable);
    if (list.length) {
      flaggedBy.current = "order";
      setUnavailable(list);
      setStale(null);
    } else {
      setStale(typeof data.error === "string" && data.error ? data.error : PRICES_CHANGED);
    }
    setConflictTick((n) => n + 1);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const er = validate();
    if (Object.keys(er).length) {
      push({ title: "Eksik bilgiler var", description: "İşaretli alanları kontrol edin.", tone: "red" });
      focusFirstWrong(er);
      return;
    }
    if (!consent) {
      setConsentError(true);
      push({ title: "Sözleşmeyi onaylayın", description: `${CONTRACT_TITLE}'ni kabul etmeniz gerekiyor.`, tone: "red" });
      document.getElementById("f-consent")?.focus();
      return;
    }
    if (onsiteCard) {
      const ce = validateCard(card);
      setCardErrors(ce);
      if (Object.keys(ce).length) {
        push({ title: "Kart bilgilerini kontrol edin", tone: "red" });
        document.getElementById("card-number")?.focus();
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
      const data = await res.json().catch(() => ({}));
      if (res.status === 409) {
        showConflict(data);
        setBusy(false);
        return;
      }
      if (!res.ok) {
        if (data.errors) {
          setErrors(data.errors);
          if (data.errors.consent) setConsentError(true);
          focusFirstWrong(data.errors);
        }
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
        // The saved form stays: a declined payment returns here and restores it.
        window.location.assign(data.paymentPageUrl);
        return;
      }
      clearDraft();
      clear();
      router.push(`/siparis/${data.order.id}`);
    } catch (err) {
      push({ title: "Sipariş gönderilemedi", description: (err as Error).message, tone: "red" });
      setBusy(false);
    }
  };

  /** "Sepeti güncelle": drops sold-out lines and lowers over-large quantities, then asks the shop for new totals. */
  const fixCart = () => {
    useCart.getState().applyAvailability(unavailable);
    setUnavailable([]);
    setStale(null);
    setQuote(null);
    setQuoteTick((n) => n + 1);
  };

  /** "Fiyatları yenile": the cart store takes the shop's current prices and stock into the lines, then the totals are asked again. */
  const refreshPrices = async () => {
    setRefreshing(true);
    await useCart.getState().refresh(true);
    setStale(null);
    setQuote(null);
    setQuoteTick((n) => n + 1);
    setRefreshing(false);
  };

  if (!hydrated || emptyCart) return <CheckoutSkeleton />;

  const field = (k: Field, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
    <div>
      <label htmlFor={`f-${k}`} className="mb-1.5 block text-sm font-medium">{label}</label>
      <input
        id={`f-${k}`}
        className="input"
        value={form[k]}
        onChange={set(k)}
        aria-invalid={Boolean(errors[k])}
        aria-describedby={[errors[k] ? `e-${k}` : "", hint ? `h-${k}` : ""].filter(Boolean).join(" ") || undefined}
        {...props}
      />
      {hint && !errors[k] && <span id={`h-${k}`} className="mt-1 block text-xs text-muted">{hint}</span>}
      {errors[k] && <span id={`e-${k}`} role="alert" className="mt-1 block text-xs text-red">{errors[k]}</span>}
    </div>
  );

  const priceText = formatPrice(total);
  // One wording for the final button: it states that the order creates an obligation to pay.
  const payLabel = onsiteCard && cardMode === "simulate"
    ? `TEST · Ödeme Yükümlülüğü ile Siparişi Ver · ${priceText}`
    : payment === "card"
      ? `Ödeme Yükümlülüğü ile Siparişi Ver · ${priceText}`
      : "Ödeme Yükümlülüğü ile Siparişi Onayla";

  return (
    <div className="container-x py-10 sm:py-14">
      <p className="label-mono">Ödeme</p>
      <h1 className="mt-3 text-4xl font-medium tracking-tight sm:text-5xl">Siparişi tamamla</h1>

      {initialError === "odeme" && (
        <Notice title="Ödeme alınamadı, kartınızdan çekim yapılmadı." data-testid="payment-failed-notice">
          {" "}{saved ? "Bilgileriniz aşağıda korundu; başka bir kart deneyebilir ya da kapıda ödemeyi seçebilirsiniz." : "Başka bir kart deneyebilir ya da kapıda ödemeyi seçebilirsiniz."}
        </Notice>
      )}
      {initialError === "dogrulanamadi" && (
        <Notice title="Ödeme sonucu doğrulanamadı." data-testid="payment-unverified-notice">
          {" "}Ödeme yaptıysanız tekrar ödeme yapmayın; siparişiniz otomatik kontrol edilir.
        </Notice>
      )}
      {initialError === "token" && (
        <Notice title="Ödeme oturumu bulunamadı." data-testid="payment-token-notice">
          {" "}Bilgilerinizi kontrol edip ödemeyi yeniden başlatın.
        </Notice>
      )}
      {(unavailable.length > 0 || stale) && (
        <div ref={conflictRef} tabIndex={-1} className="outline-none" data-testid="checkout-conflict">
          {unavailable.length > 0 ? (
            <Notice title="Sepetinizdeki bazı ürünler istediğiniz gibi sipariş edilemiyor.">
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {unavailable.map((u) => <li key={u.sku}><b className="text-ink">{u.name}</b>: {reasonText(u)}</li>)}
              </ul>
              <button type="button" className="btn btn-primary mt-4" onClick={fixCart}>Sepeti güncelle</button>
            </Notice>
          ) : (
            <Notice tone="blue" title={stale ?? PRICES_CHANGED}>
              <span className="mt-3 block">
                <button type="button" className="btn btn-primary" onClick={refreshPrices} disabled={refreshing}>{refreshing ? "Yenileniyor…" : "Fiyatları yenile"}</button>
              </span>
            </Notice>
          )}
        </div>
      )}

      <form onSubmit={submit} noValidate className="mt-8 grid gap-8 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <section className="card p-6">
            <h2 className="text-lg font-bold">1 · İletişim</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {field("firstName", "Ad", { autoComplete: "given-name", maxLength: 60, required: true })}
              {field("lastName", "Soyad", { autoComplete: "family-name", maxLength: 60, required: true })}
              {field("email", "E-posta", { type: "email", autoComplete: "email", placeholder: "ornek@eposta.com", required: true })}
              {field("phone", "Telefon", { type: "tel", autoComplete: "tel", placeholder: "05xx xxx xx xx", maxLength: 30, required: true }, payment === "card" ? "Kartlı ödemede banka doğrulaması için cep telefonu gerekir (05XX XXX XX XX)." : undefined)}
            </div>
          </section>

          <section className="card p-6">
            <h2 className="text-lg font-bold">2 · Teslimat adresi</h2>
            <div className="mt-4 grid gap-4">
              {field("line1", "Açık adres", { autoComplete: "street-address", placeholder: "Mahalle, sokak, bina no, daire", maxLength: 300, required: true })}
              <div className="grid gap-4 sm:grid-cols-3">
                {field("district", "İlçe", { autoComplete: "address-level2", maxLength: 80, required: true })}
                <div>
                  <label htmlFor="f-city" className="mb-1.5 block text-sm font-medium">İl</label>
                  <select id="f-city" className="input" value={form.city} onChange={set("city")} aria-invalid={Boolean(errors.city)} aria-describedby={errors.city ? "e-city" : undefined} autoComplete="address-level1" required>
                    <option value="">Seçin</option>
                    {cities.map((c) => <option key={c.code} value={c.name}>{c.name}</option>)}
                  </select>
                  {errors.city && <span id="e-city" role="alert" className="mt-1 block text-xs text-red">{errors.city}</span>}
                </div>
                {field("postcode", "Posta kodu (isteğe bağlı)", { inputMode: "numeric", autoComplete: "postal-code", maxLength: 5 })}
              </div>
              {/* Honeypot: hidden from people, filled by bots. */}
              <input type="text" name="website" value={form.website} onChange={set("website")} className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" />
              <div>
                <label htmlFor="f-note" className="mb-1.5 block text-sm font-medium">Sipariş notu (isteğe bağlı)</label>
                <textarea id="f-note" className="input min-h-20" value={form.note} onChange={set("note")} maxLength={500} placeholder="Kurye için not, teslimat saati vb." />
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
                const feeText = m.fee && !quote ? `+${formatPrice(m.fee)}` : quote && quote.fees > 0 && (m.id === "cod" || m.id === "cod_card") ? `+${formatPrice(quote.fees)}` : "Ücretsiz";
                return (
                  <div key={m.id} data-method={m.id}>
                    <button type="button" role="radio" aria-checked={active} aria-disabled={disabled} data-active={active} disabled={disabled} onClick={() => setPayment(m.id)} className="pay-option flex w-full items-center gap-4 p-4 text-left disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0">
                      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl transition-colors ${active ? "bg-blue text-white" : "bg-blue-soft text-blue-glow"}`}><Icon size={20} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 font-semibold">{m.title}{active && <span className="status-dot" />}{disabled && <span className="chip">Yakında</span>}<span className="ml-auto shrink-0 font-mono text-xs font-normal sm:hidden">{feeText}</span></span>
                        <span className="block text-sm text-muted">{m.description}</span>
                      </span>
                      <span className="hidden shrink-0 text-sm font-mono sm:block">{feeText}</span>
                    </button>
                    {/* iyzico's official band belongs to the card option alone: never under cash on delivery or transfer. */}
                    {m.id === "card" && !disabled && (
                      <div className="mt-3 px-1">
                        <PaymentLogos variant="checkout" />
                      </div>
                    )}
                  </div>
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
                <CardSecureVisual amount={priceText} hosted={cardMode === "hosted"} />
                <p className="mt-6 flex items-start gap-3 text-sm text-ink-2">
                  <ShieldCheck size={18} className="mt-0.5 shrink-0 text-blue" />
                  {/* Only claims what is true in the mode that is active: iyzico is named when the payment really runs on its page. */}
                  {cardMode === "hosted" ? (
                    <span>
                      <b className="text-ink">iyzico güvenli ödeme sayfası.</b> Kart bilgilerinizi bu sayfada girmezsiniz. Siparişi verdiğinizde iyzico&apos;nun ödeme sayfasına yönlendirilirsiniz; ödeme bankanızda 3D Secure ile onaylanır. Ödeme bitince sipariş onayınızla birlikte sitemize dönersiniz. Ödemeden sonra siteye dönemezseniz tekrar ödeme yapmayın.
                    </span>
                  ) : (
                    <span>
                      <b className="text-ink">Güvenli ödeme sayfası.</b> Kart bilgilerinizi bu sayfada girmezsiniz. Siparişi verdiğinizde güvenli ödeme sayfasına yönlendirilirsiniz; ödeme bankanızda 3D Secure ile onaylanır ve ödeme sonrası sipariş onayınız orada görünür.
                      {cardSingleLine && " Kartla ödeme şu an tek çeşit ürünle yapılabiliyor."}
                    </span>
                  )}
                </p>
              </motion.div>
            )}
            <p className="mt-4 flex items-start gap-2 text-xs text-muted">
              <Lock size={14} className="mt-px shrink-0" />
              <span>
                {onsiteCard
                  ? "Kart bilgileri şifreli bağlantıyla doğrudan bankaya iletilir, sitede saklanmaz; 3D Secure ile onaylanır."
                  : payment === "card"
                    ? `Kart bilgileriniz bu sitede girilmez ve saklanmaz; ödeme ${cardMode === "hosted" ? "iyzico'nun " : ""}güvenli sayfasında alınır.`
                    : payment === "bacs"
                      ? "Havale / EFT için kart bilgisi istenmez; banka bilgileri sipariş sonrası iletilir."
                      : payment === "cod"
                        ? "Kart bilgisi istenmez; ödemeyi teslimatta kuryeye nakit yaparsınız."
                        : "Kart bilgileriniz sitede saklanmaz; kapıda ödeme kuryenin POS cihazı ile yapılır."}
              </span>
            </p>
          </section>
        </div>

        <aside className="card h-fit p-6 lg:sticky lg:top-24">
          <h2 className="text-lg font-bold">Sipariş özeti</h2>
          <DeliveryNote className="mt-4" />
          {(payment === "card" || payment === "bacs") && <p className="mt-2 px-1 text-xs leading-snug text-muted" data-testid="dispatch-limit">{DISPATCH_LIMIT}</p>}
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
            <div className="flex items-baseline justify-between gap-3 border-t border-line pt-3 text-base">
              <dt className="font-semibold">Toplam</dt>
              <dd className="text-2xl font-bold tabular-nums"><AnimatedNumber value={total} /></dd>
            </div>
            <p className="text-xs text-muted">Ürün fiyatlarına KDV dahildir.</p>
          </dl>
          <div className="mt-5">
            <label htmlFor="f-consent" className="flex min-h-11 cursor-pointer items-start gap-3 text-sm leading-snug text-ink-2">
              <input
                id="f-consent"
                type="checkbox"
                checked={consent}
                onChange={(e) => { setConsent(e.target.checked); setConsentError(false); }}
                required
                aria-invalid={consentError}
                aria-describedby={consentError ? "consent-err" : undefined}
                className="mt-0.5 h-6 w-6 shrink-0 accent-[#1567e6]"
              />
              <span>
                <Link href={CONTRACT_PATH} target="_blank" className="underline hover:text-blue">{CONTRACT_TITLE}</Link>&apos;ni okudum ve kabul ediyorum.
              </span>
            </label>
            {consentError && <span id="consent-err" role="alert" className="mt-2 block text-xs text-red">Devam etmek için sözleşmeyi onaylayın.</span>}
            {sellerLine && <p className="mt-2 text-xs leading-snug text-muted" data-testid="seller-line">Satıcı: {sellerLine}</p>}
            {/* The Aydınlatma Metni is a notice, not something to accept: a plain line, no tick. */}
            <p className="mt-2 text-xs leading-snug text-muted" data-testid="kvkk-notice">
              Kişisel verileriniz, <Link href={PRIVACY_PATH} target="_blank" className="underline hover:text-blue">{PRIVACY_TITLE}</Link> kapsamında işlenir.
            </p>
          </div>
          <p id="obligation-note" className="mt-5 text-center text-xs font-medium leading-snug text-ink-2">Siparişi vermekle ödeme yükümlülüğü altına girersiniz.</p>
          <button type="submit" disabled={busy || cardBlocked || unavailable.length > 0} aria-describedby={unavailable.length > 0 ? "obligation-note pay-blocked" : "obligation-note"} className="btn btn-primary btn-pulse mt-3 w-full whitespace-normal text-center leading-snug !py-4">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={busy ? "busy" : "idle"} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: duration.micro }} className="inline-flex items-center justify-center gap-2">
                {busy ? (<><Loader2 size={18} className="animate-spin" /> İşleniyor…</>) : payLabel}
              </motion.span>
            </AnimatePresence>
          </button>
          {unavailable.length > 0 && <p id="pay-blocked" className="mt-2 text-center text-xs text-red">Sipariş için önce sepetinizi güncelleyin.</p>}
          <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-muted"><ShieldCheck size={14} /> Ödemeniz şifreli bağlantıyla işlenir.</p>
        </aside>
      </form>
    </div>
  );
}
