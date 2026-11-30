/**
 * Password hashes for the owner screen (/yonetim). Pure TypeScript with only node:crypto, so the CLI
 * (`npm run admin:sifre`, scripts/admin-password.mjs) loads the very same code through Node's type stripping.
 *
 * Stored form, self-describing and safe inside an env file (no "$", "#", "," or ":"):
 *   scrypt.<N>.<r>.<p>.<salt base64url>.<hash base64url>
 * ADMIN_USERS is a comma-separated list of "email:hash" entries.
 */
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const N = 16384;
const R = 8;
const P = 1;
const KEY_LEN = 32;
/** Accepted cost range: a hash with a silly N would either be weak or tie up the host for seconds. */
const MIN_N = 16384;
const MAX_N = 131072;
export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 200;

const maxmem = (n: number, r: number) => 256 * n * r + 1024 * 1024;

export function hashPassword(password: string, salt: Buffer = randomBytes(16)): string {
  const key = scryptSync(password.normalize("NFC"), salt, KEY_LEN, { N, r: R, p: P, maxmem: maxmem(N, R) });
  return ["scrypt", N, R, P, salt.toString("base64url"), key.toString("base64url")].join(".");
}

interface Parsed {
  n: number;
  r: number;
  p: number;
  salt: Buffer;
  key: Buffer;
}

export function parseHash(stored: string): Parsed | undefined {
  const parts = stored.trim().split(".");
  if (parts.length !== 6 || parts[0] !== "scrypt") return undefined;
  const [n, r, p] = parts.slice(1, 4).map(Number);
  if (![n, r, p].every(Number.isInteger) || n < MIN_N || n > MAX_N || (n & (n - 1)) !== 0 || r < 1 || r > 16 || p < 1 || p > 4) return undefined;
  if (!/^[A-Za-z0-9_-]{16,}$/.test(parts[4]) || !/^[A-Za-z0-9_-]{32,}$/.test(parts[5])) return undefined;
  const salt = Buffer.from(parts[4], "base64url");
  const key = Buffer.from(parts[5], "base64url");
  if (salt.length < 12 || key.length < 16) return undefined;
  return { n, r, p, salt, key };
}

/** Constant-time check. A malformed hash never matches. */
export function verifyPassword(password: string, stored: string): boolean {
  const h = parseHash(stored);
  if (!h || typeof password !== "string" || password.length === 0 || password.length > MAX_PASSWORD_LENGTH) return false;
  let derived: Buffer;
  try {
    derived = scryptSync(password.normalize("NFC"), h.salt, h.key.length, { N: h.n, r: h.r, p: h.p, maxmem: maxmem(h.n, h.r) });
  } catch {
    return false;
  }
  return derived.length === h.key.length && timingSafeEqual(derived, h.key);
}

/**
 * A fixed hash to verify against when the e-mail is unknown, so "no such user" costs the same time as "wrong password".
 * Its password is random and thrown away.
 */
let dummy: string | undefined;
export const dummyHash = () => (dummy ??= hashPassword(randomBytes(24).toString("hex")));

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
const EMAIL = /^[^@\s:,]+@[^@\s:,]+\.[^@\s:,]+$/;
export const validEmail = (email: string) => EMAIL.test(email) && email.length <= 120;

export interface AdminUser {
  email: string;
  hash: string;
}

/** ADMIN_USERS → users. Broken entries are skipped and reported (by e-mail only, never the hash). */
export function parseAdminUsers(raw: string | undefined): { users: AdminUser[]; invalid: string[] } {
  const users: AdminUser[] = [];
  const invalid: string[] = [];
  for (const entry of (raw ?? "").split(",").map((s) => s.trim()).filter(Boolean)) {
    const i = entry.indexOf(":");
    const email = normalizeEmail(i > 0 ? entry.slice(0, i) : entry);
    const hash = i > 0 ? entry.slice(i + 1).trim() : "";
    if (!validEmail(email) || !parseHash(hash) || users.some((u) => u.email === email)) {
      invalid.push(validEmail(email) ? email : `#${invalid.length + users.length + 1}`);
      continue;
    }
    users.push({ email, hash });
  }
  return { users, invalid };
}

/** Password rules for the CLI: long enough, not the e-mail, not one repeated character. */
export function passwordProblem(password: string, email = ""): string | undefined {
  if (password.length < MIN_PASSWORD_LENGTH) return `En az ${MIN_PASSWORD_LENGTH} karakter olmalı.`;
  if (password.length > MAX_PASSWORD_LENGTH) return `En fazla ${MAX_PASSWORD_LENGTH} karakter olabilir.`;
  if (new Set(password).size < 5) return "Çok az farklı karakter var.";
  const local = email.split("@")[0].toLowerCase();
  if (local.length >= 4 && password.toLowerCase().includes(local)) return "E-posta adınızı içermemeli.";
  return undefined;
}
