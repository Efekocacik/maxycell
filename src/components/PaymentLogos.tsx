import Image from "next/image";
import { cn } from "@/lib/utils";

/** iyzico's official payment-logo band (iyzico ile Öde, Mastercard, Visa, American Express, Troy), supplied as one file. Never redraw it. */
const BAND = { src: "/payment/iyzico-band.png", width: 858, height: 64 };

export const PAYMENT_LOGOS_ALT = "iyzico ile Öde, Mastercard, Visa, American Express, Troy ile güvenli ödeme";

/** Rendered width in px per placement; the height always follows the file's own proportions, so the band is never stretched. */
const WIDTH = { footer: 300, checkout: 340 } as const;

/**
 * The payment logo band on a white pill (the logos are dark on transparent, so they need a light ground on the navy
 * footer as well as on the page). Server- and client-safe: no state, no effects.
 *  - footer: every page, under the legal links.
 *  - checkout: under the card option of /odeme (not for cash on delivery or transfer).
 */
export function PaymentLogos({ variant = "footer", className }: { variant?: keyof typeof WIDTH; className?: string }) {
  return (
    <span
      data-testid="payment-logos"
      className={cn("inline-flex max-w-full rounded-xl bg-white px-4 py-2.5", variant === "checkout" && "border border-line", className)}
    >
      {/* unoptimized: a 40 KB logo file served as-is stays pixel-exact (the optimizer's lossy re-encode would soften the small marks). */}
      <Image
        src={BAND.src}
        width={BAND.width}
        height={BAND.height}
        alt={PAYMENT_LOGOS_ALT}
        unoptimized
        style={{ width: WIDTH[variant], height: "auto", maxWidth: "100%" }}
      />
    </span>
  );
}
