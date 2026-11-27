import { beforeEach, describe, expect, it, vi } from "vitest";
import { products } from "@/data/products";

// The cart persists to localStorage; a plain in-memory stand-in is enough here.
const memory = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) });

const { useCart } = await import("@/store/cart");
const by = (sku: string) => products.find((p) => p.sku === sku)!;

const feed = (rows: { sku: string; price?: number; inStock?: boolean; maxQuantity?: number | null; comingSoon?: boolean }[]) =>
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ products: rows.map((r) => ({ price: 55, inStock: true, maxQuantity: null, comingSoon: false, ...r })) }) })));

beforeEach(() => {
  useCart.setState({ items: [], unavailable: [] });
});

describe("cart refresh against the live product feed", () => {
  it("flags stale lines (sold out, not sold, too many) and refreshes the price, without touching the quantities", async () => {
    useCart.setState({
      items: [
        { product: by("MXC-CR2032-6"), quantity: 2 },
        { product: by("MXC-CR2450-6"), quantity: 1 },
        { product: by("MXC-CR1616-6"), quantity: 9 },
        { product: by("MXC-AG13-12"), quantity: 1 },
        { product: { ...by("MXC-CR1620-6"), sku: "MXC-GONE" }, quantity: 1 },
      ],
    });
    feed([
      { sku: "MXC-CR2032-6", price: 60 },
      { sku: "MXC-CR2450-6", inStock: false },
      { sku: "MXC-CR1616-6", maxQuantity: 5 },
      { sku: "MXC-AG13-12", inStock: false, comingSoon: true },
    ]);
    await useCart.getState().refresh(true);
    const s = useCart.getState();
    expect(s.items.map((i) => i.quantity)).toEqual([2, 1, 9, 1, 1]);
    expect(s.items[0].product.price).toBe(60);
    expect(s.unavailable.map((u) => [u.sku, u.reason, u.available])).toEqual([
      ["MXC-CR2450-6", "out_of_stock", undefined],
      ["MXC-CR1616-6", "limited", 5],
      ["MXC-AG13-12", "not_sold", undefined],
      ["MXC-GONE", "not_sold", undefined],
    ]);
  });

  it("'Sepeti güncelle' removes what cannot be sold and lowers what is above the stock", async () => {
    useCart.setState({ items: [{ product: by("MXC-CR2032-6"), quantity: 2 }, { product: by("MXC-CR2450-6"), quantity: 1 }, { product: by("MXC-CR1616-6"), quantity: 9 }] });
    feed([{ sku: "MXC-CR2032-6" }, { sku: "MXC-CR2450-6", inStock: false }, { sku: "MXC-CR1616-6", maxQuantity: 5 }]);
    await useCart.getState().refresh(true);
    useCart.getState().applyAvailability(useCart.getState().unavailable);
    const s = useCart.getState();
    expect(s.items.map((i) => [i.product.sku, i.quantity])).toEqual([["MXC-CR2032-6", 2], ["MXC-CR1616-6", 5]]);
    expect(s.unavailable).toEqual([]);
  });

  it("takes the list of a 409 answer as it comes", () => {
    useCart.setState({ items: [{ product: by("MXC-CR2032-6"), quantity: 2 }, { product: by("MXC-CR2450-6"), quantity: 1 }] });
    useCart.getState().applyAvailability([{ sku: "MXC-CR2450-6", name: "CR2450 · 6'lı", reason: "out_of_stock" }]);
    expect(useCart.getState().items.map((i) => i.product.sku)).toEqual(["MXC-CR2032-6"]);
  });

  it("leaves the cart alone when the feed is unreachable", async () => {
    useCart.setState({ items: [{ product: by("MXC-CR2032-6"), quantity: 2 }] });
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => ({}) })));
    await useCart.getState().refresh(true);
    expect(useCart.getState().items).toHaveLength(1);
    expect(useCart.getState().unavailable).toEqual([]);
  });

  it("drops a flag when its line is removed or brought within the limit", () => {
    useCart.setState({
      items: [{ product: by("MXC-CR1616-6"), quantity: 9 }, { product: by("MXC-CR2450-6"), quantity: 1 }],
      unavailable: [
        { sku: "MXC-CR1616-6", name: "CR1616 · 6'lı", reason: "limited", available: 5 },
        { sku: "MXC-CR2450-6", name: "CR2450 · 6'lı", reason: "out_of_stock" },
      ],
    });
    useCart.getState().setQuantity("MXC-CR1616-6", 5);
    expect(useCart.getState().unavailable.map((u) => u.sku)).toEqual(["MXC-CR2450-6"]);
    useCart.getState().remove("MXC-CR2450-6");
    expect(useCart.getState().unavailable).toEqual([]);
  });
});
