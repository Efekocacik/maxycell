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

  /** A correct password clears the e-mail's counter (the address keeps its history: it may be guessing several accounts). */
  succeed(key: string) {
    this.fails.delete(key);
  }
}

export const loginKeys = (ip: string, email: string) => [`ip:${ip}`, `email:${email}`];
