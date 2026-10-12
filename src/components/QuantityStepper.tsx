"use client";
import { Minus, Plus } from "lucide-react";

export function QuantityStepper({ value, onChange, min = 1, max = 99, size = "md" }: { value: number; onChange: (v: number) => void; min?: number; max?: number; size?: "sm" | "md" }) {
  const h = size === "sm" ? "h-9" : "h-12";
  const w = size === "sm" ? "w-9" : "w-12";
  return (
    <div className={`inline-flex items-center rounded-full border border-line bg-white ${h}`} role="group" aria-label="Adet">
      <button type="button" className={`${w} h-full grid place-items-center rounded-l-full hover:bg-surface-2 disabled:opacity-40`} onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label="Azalt">
        <Minus size={16} />
      </button>
      <input
        className="w-10 text-center font-semibold bg-transparent outline-none tabular-nums"
        inputMode="numeric"
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value.replace(/\D/g, ""));
          if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n || min)));
        }}
        aria-label="Adet"
      />
      <button type="button" className={`${w} h-full grid place-items-center rounded-r-full hover:bg-surface-2 disabled:opacity-40`} onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label="Artır">
        <Plus size={16} />
      </button>
    </div>
  );
}
