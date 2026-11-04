"use client";
import { useState } from "react";
import { formatCardNumber, digitsOnly, detectBrand, maxLength, type CardInput } from "@/lib/card";
import { CardPreview } from "./CardPreview";

const months = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));
const thisYear = new Date().getFullYear();
const years = Array.from({ length: 12 }, (_, i) => String(thisYear + i));

interface Props {
  value: CardInput;
  onChange: (next: CardInput) => void;
  errors?: Partial<Record<keyof CardInput, string>>;
  testMode?: boolean;
}

/** Card entry with a live preview; the preview flips to the back while the CVV is focused. */
export function CardForm({ value, onChange, errors = {}, testMode }: Props) {
  const [flipped, setFlipped] = useState(false);
  const set = (k: keyof CardInput, v: string) => onChange({ ...value, [k]: v });
  const brand = detectBrand(value.number);

  return (
    <div className="rounded-2xl border border-line bg-surface-2 p-4 sm:p-6">
      <CardPreview number={value.number} holder={value.holder} month={value.month} year={value.year} cvv={value.cvv} flipped={flipped} className="-mt-10 mb-6 sm:-mt-12" />
      {testMode && (
        <p className="mb-4 rounded-xl border border-blue-glow/30 bg-blue-soft px-3 py-2 text-xs font-semibold text-blue-glow">
          TEST MODU · gerçek tahsilat yapılmaz. iyzico anahtarı girildiğinde gerçek 3D Secure akışı çalışır. Deneme kartı: 5528 7900 0000 0008.
        </p>
      )}
      <div className="grid gap-4">
        <div>
          <label htmlFor="card-number" className="mb-1.5 block text-sm font-medium">Card Number</label>
          <input
            id="card-number"
            className="input font-mono tracking-[0.12em]"
            inputMode="numeric"
            autoComplete="cc-number"
            placeholder="#### #### #### ####"
            value={formatCardNumber(value.number)}
            maxLength={maxLength(brand) + 4}
            onChange={(e) => set("number", digitsOnly(e.target.value).slice(0, maxLength(detectBrand(e.target.value))))}
            aria-invalid={Boolean(errors.number)}
            aria-describedby={errors.number ? "card-number-err" : undefined}
          />
          {errors.number && <span id="card-number-err" role="alert" className="mt-1 block text-xs text-red">{errors.number}</span>}
        </div>
        <div>
          <label htmlFor="card-holder" className="mb-1.5 block text-sm font-medium">Card Holder</label>
          <input
            id="card-holder"
            className="input uppercase"
            autoComplete="cc-name"
            value={value.holder}
            onChange={(e) => set("holder", e.target.value.replace(/[^a-zA-ZçğıöşüÇĞİÖŞÜ\s'.-]/g, "").slice(0, 40))}
            aria-invalid={Boolean(errors.holder)}
            aria-describedby={errors.holder ? "card-holder-err" : undefined}
          />
          {errors.holder && <span id="card-holder-err" role="alert" className="mt-1 block text-xs text-red">{errors.holder}</span>}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1fr_6rem]">
          <div>
            <label htmlFor="card-month" className="mb-1.5 block text-sm font-medium">Expiration Date</label>
            <select id="card-month" className="input" autoComplete="cc-exp-month" value={value.month} onChange={(e) => set("month", e.target.value)} aria-invalid={Boolean(errors.month)} aria-describedby={errors.month ? "card-exp-err" : undefined}>
              <option value="">Month</option>
              {months.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="card-year" className="mb-1.5 block text-sm font-medium opacity-0">Yıl</label>
            <select id="card-year" className="input" autoComplete="cc-exp-year" value={value.year} onChange={(e) => set("year", e.target.value)} aria-invalid={Boolean(errors.month)} aria-describedby={errors.month ? "card-exp-err" : undefined}>
              <option value="">Year</option>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label htmlFor="card-cvv" className="mb-1.5 block text-sm font-medium">CVV</label>
            <input
              id="card-cvv"
              className="input font-mono"
              inputMode="numeric"
              autoComplete="cc-csc"
              value={value.cvv}
              maxLength={brand === "amex" ? 4 : 3}
              onFocus={() => setFlipped(true)}
              onBlur={() => setFlipped(false)}
              onChange={(e) => set("cvv", digitsOnly(e.target.value).slice(0, 4))}
              aria-invalid={Boolean(errors.cvv)}
              aria-describedby={errors.cvv ? "card-exp-err" : undefined}
            />
          </div>
        </div>
        {(errors.month || errors.cvv) && <span id="card-exp-err" role="alert" className="text-xs text-red">{errors.month ?? errors.cvv}</span>}
      </div>
    </div>
  );
}
