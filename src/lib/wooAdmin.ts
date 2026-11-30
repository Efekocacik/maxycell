import "server-only";
import { env } from "./env";
import { createWooAdminClient, WooAdminError, type WooAdminClient } from "./wooAdminClient";

/**
 * The owner screen's store access, from WOO_ADMIN_KEY / WOO_ADMIN_SECRET only. These keys are read nowhere else:
 * orderMode, wooConfigured and the checkout keep using WOO_CONSUMER_* (a unit test holds that line).
 *
 * What the key may do is learned at run time: a read that answers proves "read"; WOO_ADMIN_WRITE=1 shows the buttons,
 * and a 401/403 on the first write marks the key read-only (until the app restarts with a new key).
 */
export type ReadState = "unknown" | "ok" | "denied" | "error";

const state = { read: "unknown" as ReadState, readAt: 0, writeDenied: false };

let client: WooAdminClient | undefined | null = null;
export function storeClient(): WooAdminClient | undefined {
  if (client !== null) return client;
  try {
    client = env.wooUrl && env.wooAdminKey && env.wooAdminSecret ? createWooAdminClient({ url: env.wooUrl, key: env.wooAdminKey, secret: env.wooAdminSecret }) : undefined;
  } catch (err) {
    console.error("[yonetim] store key not usable:", (err as Error).message);
    client = undefined;
  }
  return client;
}

export const storeKeyConfigured = () => Boolean(storeClient());

/** Run a read against the store and remember whether the key could read. Never throws: undefined = not available. */
export async function storeRead<T>(fn: (c: WooAdminClient) => Promise<T>): Promise<T | undefined> {
  const c = storeClient();
  if (!c) return undefined;
  try {
    const out = await fn(c);
    state.read = "ok";
    state.readAt = Date.now();
    return out;
  } catch (err) {
    state.read = err instanceof WooAdminError && err.denied ? "denied" : "error";
    state.readAt = Date.now();
    console.error("[yonetim] store read failed:", (err as Error).message);
    return undefined;
  }
}

export type WriteResult<T> = { ok: true; value: T } | { ok: false; denied: boolean; message: string };

export async function storeWrite<T>(fn: (c: WooAdminClient) => Promise<T>): Promise<WriteResult<T>> {
  const c = storeClient();
  if (!c) return { ok: false, denied: false, message: "Mağaza anahtarı tanımlı değil." };
  try {
    return { ok: true, value: await fn(c) };
  } catch (err) {
    if (err instanceof WooAdminError && err.denied) {
      state.writeDenied = true;
      console.error("[yonetim] store refused a write (read-only key?):", err.message);
      return { ok: false, denied: true, message: "Mağaza bu anahtarla değişiklik yapılmasına izin vermedi: anahtar yalnızca 'Okuma' izinli görünüyor. teknokalite'de Okuma/Yazma izinli bir anahtar oluşturun." };
    }
    console.error("[yonetim] store write failed:", (err as Error).message);
    return { ok: false, denied: false, message: "Mağazaya ulaşılamadı ya da işlem reddedildi; birazdan tekrar deneyin." };
  }
}

export interface StoreCapability {
  configured: boolean;
  read: ReadState;
  /** Buttons are shown: WOO_ADMIN_WRITE=1, a key is set and no write has been refused yet. */
  write: boolean;
  writeDenied: boolean;
}

export const storeCapability = (): StoreCapability => ({
  configured: storeKeyConfigured(),
  read: storeKeyConfigured() ? state.read : "unknown",
  write: storeKeyConfigured() && env.wooAdminWrite && !state.writeDenied && state.read !== "denied",
  writeDenied: state.writeDenied,
});

/** For /api/health: one cheap call, at most every 5 minutes. */
export async function probeStoreRead(): Promise<ReadState> {
  if (!storeKeyConfigured()) return "unknown";
  if (state.read !== "unknown" && Date.now() - state.readAt < 300_000) return state.read;
  await storeRead((c) => c.probe());
  return state.read;
}

/** Test hook. */
export const resetStoreState = () => {
  state.read = "unknown";
  state.readAt = 0;
  state.writeDenied = false;
  client = null;
};
