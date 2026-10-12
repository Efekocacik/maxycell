import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { CheckoutPayload, OrderSummary, Product } from "./types";
import { codFeeFor, shippingFor } from "./shipping";
import { createWooOrder, fetchWooOrder, updateWooOrder, wooConfigured } from "./woocommerce";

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

export async function placeOrder(
  payload: CheckoutPayload,
  lines: { product: Product; quantity: number }[],
  opts: { status?: "processing" | "pending" | "on-hold" } = {},
): Promise<OrderSummary> {
  const status = opts.status ?? (payload.payment === "bacs" ? "on-hold" : "processing");
  const { shipping, codFee, total } = priceOrder(lines, payload.payment);
  const summaryLines = lines.map((l) => ({
    sku: l.product.sku,
    name: l.product.name,
    quantity: l.quantity,
    unitPrice: l.product.price,
  }));

  if (wooConfigured) {
    const order = await createWooOrder(payload, lines, shipping, codFee, status);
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
    status,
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
        payment: o.payment_method === "bacs" ? "bacs" : o.payment_method === "iyzico" ? "card" : "cod",
        createdAt: o.date_created,
        source: "woocommerce",
        lines: o.line_items.map((l) => ({ sku: l.sku, name: l.name, quantity: l.quantity, unitPrice: Number(l.price) })),
        customer: { firstName: o.billing.first_name, lastName: o.billing.last_name, email: o.billing.email ?? "", phone: o.billing.phone ?? "" },
        address: { line1: o.shipping.address_1 || o.billing.address_1, district: o.shipping.state || o.billing.state, city: o.shipping.city || o.billing.city, postcode: o.billing.postcode, note: o.customer_note },
      };
    } catch {
      return undefined;
    }
  }
  return (await readLocal()).find((o) => o.id === id);
}

async function updateLocal(id: string, patch: Partial<OrderSummary>) {
  const orders = await readLocal();
  const i = orders.findIndex((o) => o.id === id);
  if (i < 0) return undefined;
  orders[i] = { ...orders[i], ...patch };
  await writeLocal(orders);
  return orders[i];
}

/** Called from the iyzico callback once the hosted payment succeeds. */
export async function markOrderPaid(id: string, paymentRef: string) {
  if (wooConfigured && /^\d+$/.test(id)) {
    return updateWooOrder(id, { status: "processing", set_paid: true, transaction_id: paymentRef });
  }
  return updateLocal(id, { status: "processing", paymentRef });
}

export async function markOrderFailed(id: string, reason: string) {
  if (wooConfigured && /^\d+$/.test(id)) {
    return updateWooOrder(id, { status: "failed", customer_note: reason });
  }
  return updateLocal(id, { status: "failed", paymentRef: reason });
}
