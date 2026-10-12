import type { CategorySlug } from "./types";

/** Soft background tint per product family; the scroll scenes interpolate between the hex values. */
export const familyTint: Record<CategorySlug, { cls: string; hex: string; dot: string }> = {
  "lityum-dugme": { cls: "bg-tint-blue", hex: "#e7efff", dot: "bg-blue" },
  "alkalin-dugme": { cls: "bg-tint-red", hex: "#ffe9e6", dot: "bg-red" },
  "ozel-alkalin": { cls: "bg-tint-green", hex: "#e1f5ea", dot: "bg-green" },
};
