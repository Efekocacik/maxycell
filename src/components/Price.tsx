import { formatPrice, unitPrice } from "@/lib/format";

export function Price({ price, compareAt, packSize, size = "md" }: { price: number; compareAt?: number; packSize?: number; size?: "sm" | "md" | "lg" }) {
  const cls = size === "lg" ? "text-3xl" : size === "sm" ? "text-base" : "text-xl";
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className={`${cls} font-bold tracking-tight`}>{formatPrice(price)}</span>
      {compareAt && compareAt > price && (
        <span className="text-sm text-muted line-through">{formatPrice(compareAt)}</span>
      )}
      {packSize && (
        <span className="text-xs text-muted font-mono">
          {formatPrice(unitPrice(price, packSize))} / adet
        </span>
      )}
    </div>
  );
}
