"use client";
import { Suspense, useRef, type KeyboardEvent, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import type { Product } from "@/lib/types";
import { formatPrice, unitPrice } from "@/lib/format";
import { defaultOption, optionState, pickOption } from "@/lib/packs";
import { cn } from "@/lib/utils";

/** The pack a model page shows, from `?kart=N` (shareable). Needs a Suspense boundary: see WithPack. */
export function usePackOption(options: Product[]) {
  const params = useSearchParams();
  return pickOption(options, params.get("kart"));
}

/**
 * Writes the choice into the address bar without a navigation: Next.js syncs `replaceState` with useSearchParams, so
 * the buy box and the sticky bar follow, and the link can be shared. Replace, not push: picking packs is not history.
 */
export function selectPack(cards: number) {
  const url = new URL(window.location.href);
  url.searchParams.set("kart", String(cards));
  window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
}

function FromUrl({ options, children }: { options: Product[]; children: (selected: Product) => ReactNode }) {
  return <>{children(usePackOption(options))}</>;
}

/**
 * Renders `children` with the selected pack. The page is prerendered without search params, so the prerendered HTML
 * (the Suspense fallback) shows the default pack and the browser swaps in the one `?kart=` asks for: no mismatch.
 * Models with a single option never read the URL.
 */
export function WithPack({ options, children }: { options: Product[]; children: (selected: Product) => ReactNode }) {
  const fallback = defaultOption(options);
  if (options.length < 2) return <>{children(fallback)}</>;
  return (
    <Suspense fallback={children(fallback)}>
      <FromUrl options={options}>{children}</FromUrl>
    </Suspense>
  );
}

/**
 * Pack options of a model as a radio group (1–5 cards): pieces, price and price per piece on each. "Yakında" options
 * (no store product) are shown but cannot be chosen; sold-out ones can be chosen and say "Stokta yok".
 * Keyboard: arrows move (and select) between the choosable options, Home / End jump to the first / last.
 */
export function PackSelector({ options, selected, onSelect = selectPack }: { options: Product[]; selected: Product; onSelect?: (cards: number) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const choosable = options.map((o, i) => (o.comingSoon ? -1 : i)).filter((i) => i >= 0);

  const move = (from: number, e: KeyboardEvent<HTMLButtonElement>) => {
    const at = choosable.indexOf(from);
    let to: number | undefined;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") to = choosable[(at + 1) % choosable.length];
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") to = choosable[(at - 1 + choosable.length) % choosable.length];
    else if (e.key === "Home") to = choosable[0];
    else if (e.key === "End") to = choosable[choosable.length - 1];
    if (to === undefined) return;
    e.preventDefault();
    onSelect(options[to].cards ?? 1);
    refs.current[to]?.focus();
  };

  return (
    <div role="radiogroup" aria-label="Paket seçimi" className="grid gap-2">
      {options.map((o, i) => {
        const state = optionState(o);
        const checked = o.sku === selected.sku;
        const cards = o.cards ?? 1;
        return (
          <button
            key={o.sku}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-disabled={state === "coming_soon" || undefined}
            disabled={state === "coming_soon"}
            tabIndex={checked ? 0 : -1}
            data-pack={cards}
            onClick={() => onSelect(cards)}
            onKeyDown={(e) => move(i, e)}
            className={cn(
              "flex min-h-12 items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-left text-sm transition-colors",
              checked ? "border-ink bg-surface ring-1 ring-ink" : "border-line hover:border-ink/40",
              state === "coming_soon" && "cursor-not-allowed opacity-55 hover:border-line",
            )}
          >
            <span className="flex items-center gap-3">
              <span aria-hidden className={cn("grid h-4 w-4 shrink-0 place-items-center rounded-full border", checked ? "border-ink" : "border-line")}>
                {checked && <span className="h-2 w-2 rounded-full bg-ink" />}
              </span>
              <span>
                <span className="font-semibold">{cards} kart</span>
                <span className="text-muted"> · {o.packSize} adet</span>
              </span>
            </span>
            <span className="text-right">
              {state === "coming_soon" ? (
                <span className="font-medium text-muted">Yakında</span>
              ) : (
                <>
                  <span className="block font-semibold tabular-nums">{formatPrice(o.price)}</span>
                  <span className={cn("block font-mono text-[10px]", state === "out_of_stock" ? "font-semibold text-red" : "text-muted")}>
                    {state === "out_of_stock" ? "Stokta yok" : `${formatPrice(unitPrice(o.price, o.packSize))}/adet`}
                  </span>
                </>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** The selected pack's stock code, for the spec table of a server-rendered page. */
export function PackSku({ options }: { options: Product[] }) {
  return <WithPack options={options}>{(p) => p.sku}</WithPack>;
}
