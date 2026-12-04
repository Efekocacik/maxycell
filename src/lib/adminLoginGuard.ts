/**
 * Login throttling for the owner screen: failed attempts are counted per visitor address AND per e-mail, so neither
 * one address trying many e-mails nor many addresses trying one e-mail gets more than MAX_FAILS guesses per window.
 * Once a key reaches the limit it stays locked for LOCK_MS after its last failure. In memory, per process.
 *
 * The map is capped at MAX_KEYS (oldest first out), but keys for which `keep` answers true (the real owner accounts)
 * are never evicted: otherwise a flood of failures with made-up e-mails would wipe the lock on the one account that
 * matters and hand out 5 fresh guesses.
 */
export const MAX_FAILS = 5;
export const WINDOW_MS = 15 * 60_000;
export const LOCK_MS = 15 * 60_000;
const MAX_KEYS = 10_000;

export interface LoginGuardOptions {
  maxKeys?: number;
  /** Keys that must never be evicted to make room. */
  keep?: (key: string) => boolean;
}

export class LoginGuard {
  private fails = new Map<string, number[]>();
  private readonly maxKeys: number;
  private readonly keep: (key: string) => boolean;

  constructor(private readonly max = MAX_FAILS, private readonly windowMs = WINDOW_MS, private readonly lockMs = LOCK_MS, opts: LoginGuardOptions = {}) {
    this.maxKeys = opts.maxKeys ?? MAX_KEYS;
    this.keep = opts.keep ?? (() => false);
  }

  private recent(key: string, now: number) {
    const list = (this.fails.get(key) ?? []).filter((t) => now - t < Math.max(this.windowMs, this.lockMs));
    if (list.length) this.fails.set(key, list);
    else this.fails.delete(key);
    return list;
  }

  /** Milliseconds until this key may try again (0 = not locked). */
  lockedFor(key: string, now = Date.now()): number {
    const list = this.recent(key, now);
    const inWindow = list.filter((t) => now - t < this.windowMs);
    if (inWindow.length < this.max) return 0;
    const last = list[list.length - 1];
    return Math.max(0, last + this.lockMs - now);
  }

  /** The longest lock of all keys involved in one attempt. */
  check(keys: string[], now = Date.now()): number {
    return Math.max(0, ...keys.map((k) => this.lockedFor(k, now)));
  }

  /**
   * `check` and `fail` in one synchronous step: when no key is locked, the attempt is counted on every key as a failure
   * right away, BEFORE the (async) password check. Counting it only after the check would let requests that overlap
   * while scrypt runs all pass `check` first: 25 guesses at once instead of 5. Returns 0 when charged, otherwise the
   * wait in ms (nothing charged). Settle a charged attempt with `refund` (no check ran, or the address after a right
   * password) and `succeed` (the account's counter after a right password); a wrong password keeps the charge.
   */
  charge(keys: string[], now = Date.now()): number {
    const wait = this.check(keys, now);
    if (wait === 0) this.fail(keys, now);
    return wait;
  }

  /** Takes back the charge `charge(keys, at)` made, leaving every other count on these keys as it was. */
  refund(keys: string[], at: number) {
    for (const k of keys) {
      const list = this.fails.get(k);
      const i = list?.lastIndexOf(at) ?? -1;
      if (!list || i < 0) continue;
      list.splice(i, 1);
      if (!list.length) this.fails.delete(k);
    }
  }

  fail(keys: string[], now = Date.now()) {
    for (const k of keys) {
      const list = this.recent(k, now);
      if (list.length < this.max * 4) list.push(now);
      this.fails.delete(k);
      this.fails.set(k, list);
    }
    if (this.fails.size <= this.maxKeys) return;
    for (const k of this.fails.keys()) {
      if (this.fails.size <= this.maxKeys) break;
      if (!this.keep(k)) this.fails.delete(k);
    }
  }

  /**
   * A correct password clears the account's counter: the e-mail's, or the known device's when it logged in with one
   * (the address keeps its history, minus this attempt's charge: it may be guessing several accounts).
   */
  succeed(key: string) {
    this.fails.delete(key);
  }
}

export const emailKey = (email: string) => `email:${email}`;
export const deviceKey = (id: string) => `device:${id}`;

/**
 * The counters one attempt is checked against and charged to: [address, account]. With a valid known-device cookie only
 * that device's counter is used: neither the e-mail's (strangers who know the e-mail cannot lock the owner's own browser
 * out, and the owner logging in hands them no fresh guesses) nor the address's (on hosts without a trusted forwarded
 * address it is a User-Agent fingerprint anyone can copy, so strangers could lock a common browser out through it).
 * The device's own counter and the known-device fuse mean a stolen cookie is no way around the 5-guesses rule either;
 * the cookie itself is signed and cannot be made up.
 */
export function loginKeys(ip: string, email: string): [address: string, account: string];
export function loginKeys(ip: string, email: string, deviceId: string | undefined): string[];
export function loginKeys(ip: string, email: string, deviceId?: string): string[] {
  return deviceId ? [deviceKey(deviceId)] : [`ip:${ip}`, emailKey(email)];
}

/**
 * Shop-wide caps on password checks (each one is a ~16 MB scrypt). The per-visitor counters key on an address the
 * visitor can partly choose (X-Forwarded-For entries, or the browser fingerprint on hosts without one), so they alone
 * cannot bound the total. Logins from a known device have a budget of their own: a flood of strangers exhausting the
 * main one must not lock the owner out.
 */
export const LOGIN_FUSE = { scope: "admin-login-verify", limit: 30, windowMs: 60_000 } as const;
export const KNOWN_DEVICE_FUSE = { scope: "admin-login-verify-known-device", limit: 10, windowMs: 60_000 } as const;
