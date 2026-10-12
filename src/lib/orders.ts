import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { CheckoutPayload, OrderSummary, Product } from "./types";
import { codFeeFor, shippingFor } from "./shipping";
import { createWooOrder, fetchWooOrder, wooConfigured } from "./woocommerce";

const dataDir = path.join(process.cwd(), ".data");
const file = path.join(dataDir, "orders.json");

async function readLocal(): Promise<OrderSummary[]> {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return [];
  }
}

async function writeLocal(orders: OrderSummary[]) {
  await mkdir(dataDir, { recursive: true });
  await writeFile(file, JSON.stringify(orders, null, 2));
}

export function priceOrder(lines: { product: Product; quantity: number }[], payment: string) {
  const subtotal = lines.reduce((s, l) => s + l.product.price * l.quantity, 0);
  const shipping = shippingFor(subtotal);
  const codFee = codFeeFor(payment);
  return { subtotal, shipping, codFee, total: subtotal + shipping + codFee };
}

export async function placeOrder(payload: CheckoutPayload, lines: { product: Product; quantity: number }[]): Promise<OrderSummary> {
  const { shipping, codFee, total } = priceOrder(lines, payload.payment);
  const summaryLines = lines.map((l) => ({
    sku: l.product.sku,
    name: l.product.name,
    quantity: l.quantity,
    unitPrice: l.product.price,
  }));

  if (wooConfigured) {
    const order = await createWooOrder(payload, lines, shipping, codFee);
    return {
      id: String(order.id),
      number: order.number,
      status: order.status,
      total: Number(order.total),
      payment: payload.payment,
      createdAt: order.date_created,
      source: "woocommerce",
      lines: summaryLines,
      customer: payload.customer,
      address: payload.address,
    };
  }

  const orders = await readLocal();
  const seq = orders.length + 1001;
  const order: OrderSummary = {
    id: `MXC${seq}`,
    number: String(seq),
    status: "processing",
    total,
    payment: payload.payment,
    createdAt: new Date().toISOString(),
    source: "local",
    lines: summaryLines,
    customer: payload.customer,
    address: payload.address,
  };
  orders.push(order);
  await writeLocal(orders);
  return order;
}

export async function getOrder(id: string): Promise<OrderSummary | undefined> {
  if (wooConfigured && /^\d+$/.test(id)) {
    try {
      const o = await fetchWooOrder(id);
      return {
        id: String(o.id),
        number: o.number,
        status: o.status,
        total: Number(o.total),
        payment: o.payment_method === "bacs" ? "bacs" : "cod",
        createdAt: o.date_created,
        source: "woocommerce",
        lines: o.line_items.map((l) => ({ sku: l.sku, name: l.name, quantity: l.quantity, unitPrice: Number(l.price) })),
        customer: { firstName: "", lastName: "", email: "", phone: "" },
        address: { line1: "", district: "", city: "" },
      };
    } catch {
      return undefined;
    }
  }
  return (await readLocal()).find((o) => o.id === id);
}
