import { cn } from "@/lib/utils";
import { DISPATCH_NOTE } from "@/lib/shipping";

/**
 * Flat delivery truck in the brand colours: blue cargo box, dark cab, wheels that turn and speed lines that
 * stream past (CSS only, see .truck-* in globals.css; reduced motion stops them). Drawn for a light surface:
 * put it on white or the sand canvas, not directly on the dark hero.
 */
export function DeliveryTruck({ className }: { className?: string }) {
  const wheel = (cx: number) => (
    <g className="truck-wheel">
      <circle cx={cx} cy="49" r="8" fill="#0c1018" />
      <circle cx={cx} cy="49" r="3.4" fill="#e2e2da" />
      <path d={`M${cx} 43.4v2.2M${cx} 52.4v2.2M${cx - 5.6} 49h2.2M${cx + 3.4} 49h2.2`} stroke="#e2e2da" strokeWidth="1.4" strokeLinecap="round" />
    </g>
  );
  return (
    <svg viewBox="0 0 104 60" className={cn("block", className)} fill="none" aria-hidden="true" focusable="false">
      <g className="truck-lines" stroke="#1567e6" strokeWidth="3" strokeLinecap="round" opacity="0.45">
        <path d="M3 20h15M8 31h12M1 42h10" />
      </g>
      <g className="truck-body">
        <rect x="24" y="9" width="46" height="36" rx="5" fill="#1567e6" />
        <path d="M33 20h22M33 28h14" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity="0.9" />
        <path d="M70 19h13.5c1.7 0 3.3.9 4.2 2.3l8.6 13c.6.9.9 1.9.9 3V45H70V19z" fill="#0c1018" />
        <path d="M75 24h7.5l6.2 9H75z" fill="#cfe0ff" />
        <rect x="24" y="45" width="73" height="3" rx="1.5" fill="#0c1018" />
        {wheel(41)}
        {wheel(84)}
      </g>
    </svg>
  );
}

/** Delivery promise with the little truck, for cart and checkout summaries: the short headline plus the one conditional dispatch sentence. */
export function DeliveryNote({ className }: { className?: string }) {
  return (
    <p className={cn("flex items-center gap-3 rounded-2xl bg-surface-2 px-3 py-2.5 text-sm", className)} data-testid="delivery-note">
      <DeliveryTruck className="h-8 w-14 shrink-0" />
      <span className="leading-snug">
        <b className="block font-semibold text-ink">Ertesi gün kargoda</b>
        <span className="text-xs text-ink-2">{DISPATCH_NOTE}</span>
      </span>
    </p>
  );
}
