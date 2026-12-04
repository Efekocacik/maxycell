import "server-only";
import { appendFile, chmod, mkdir, open, rename, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { env } from "./env";

/**
 * Who did what on the owner screen: <DATA_DIR>/admin-audit.jsonl (mode 0600), one line per event.
 * Logins (success and failure), logouts and every order action with its result. Never a password, a token or customer data.
 *
 * At MAX_FILE_BYTES the file is renamed to admin-audit.1.jsonl (replacing the previous one) and a new file is started:
 * a full log must never silence the trail. Login noise that strangers can produce at will (attempts on a locked key or
 * against the shop-wide cap, failures with an e-mail that is no owner account) is written at most once a minute per kind,
 * with `suppressed` counting the ones left out since the previous line; a count still pending once its minute has passed
 * goes out as a summary line with the next line of any kind. Everything else is always written.
 */
export const AUDIT_FILE = "admin-audit.jsonl";
export const AUDIT_FILE_OLD = "admin-audit.1.jsonl";
/** `who` of a failed login whose e-mail field is not an owner account (the text typed there may be a password). */
export const UNKNOWN_WHO = "(bilinmeyen)";
const DEFAULT_MAX_FILE_BYTES = 20 * 1024 * 1024;
let maxFileBytes = DEFAULT_MAX_FILE_BYTES;
const NOISE_WINDOW_MS = 60_000;
/** A rotation lock older than this was left by a crashed process. */
const LOCK_STALE_MS = 30_000;
/** Lines printed to the platform log per minute when the file cannot be written. */
const CONSOLE_PER_MINUTE = 30;

export interface AuditEvent {
  who: string;
  action: string;
  order?: string;
  result: string;
  detail?: string;
  ip?: string;
}

/** Tests only: a small cap to exercise rotation. */
export const setAuditLimit = (bytes = DEFAULT_MAX_FILE_BYTES) => {
  maxFileBytes = bytes;
};

/**
 * Login lines a visitor without a password can produce as often as the per-visitor limits let them: kept, but thinned.
 * A wrong password for a real owner account is not noise (the e-mail lock bounds it anyway), nor is any success.
 */
export const isNoise = (e: AuditEvent) =>
  e.action === "login" && (e.result === "locked" || e.result === "limited" || (e.result === "fail" && e.who === UNKNOWN_WHO));

/**
 * Per kind of noise: when its last line was written and how many were left out since. Keys are few (owner e-mails + one).
 */
interface NoiseKind {
  at: number;
  suppressed: number;
  kind: Pick<AuditEvent, "who" | "action" | "result">;
}
const noise = new Map<string, NoiseKind>();
const printing = { windowStart: 0, printed: 0, skipped: 0 };

export const resetAuditThrottle = () => {
  noise.clear();
  Object.assign(printing, { windowStart: 0, printed: 0, skipped: 0 });
};

const noiseKey = (e: AuditEvent) => `${e.action}|${e.result}|${e.who}`;

/** undefined = leave this one out; otherwise the number of similar events left out before it. */
function throttle(event: AuditEvent, now: number): number | undefined {
  if (!isNoise(event)) return 0;
  const key = noiseKey(event);
  const s = noise.get(key);
  if (s && now - s.at < NOISE_WINDOW_MS) {
    s.suppressed++;
    return undefined;
  }
  if (noise.size >= 100 && !s) noise.delete(noise.keys().next().value!);
  noise.set(key, { at: now, suppressed: 0, kind: { who: event.who, action: event.action, result: event.result } });
  return s?.suppressed ?? 0;
}

/**
 * Counts left out whose minute has passed, as summary lines (`summary: true`: no event of their own, only how many of
 * that kind went unwritten). Written with whatever is logged next, of any kind: otherwise an attack that stops would
 * leave its last count unwritten until the next stranger line of the very same kind, which may never come. The summary
 * counts as that kind's line for the minute.
 */
function dueSummaries(now: number): string[] {
  const out: string[] = [];
  for (const s of noise.values()) {
    if (!s.suppressed || now - s.at < NOISE_WINDOW_MS) continue;
    out.push(JSON.stringify({ at: new Date(now).toISOString(), ...s.kind, summary: true, suppressed: s.suppressed }));
    s.at = now;
    s.suppressed = 0;
  }
  return out;
}

/**
 * Renames a full log out of the way. Passenger may run several app processes: the rename is done under a lock file
 * (O_EXCL) and only after a fresh size check inside it, so two processes can't both rotate (the second would move the
 * new, nearly empty file over the old generation). Without the lock this write simply goes to the full file.
 */
async function rotateIfFull(file: string) {
  const size = await stat(file).then((s) => s.size).catch(() => 0);
  if (size < maxFileBytes) return;
  const lock = `${file}.lock`;
  try {
    await (await open(lock, "wx", 0o600)).close();
  } catch {
    const age = await stat(lock).then((s) => Date.now() - s.mtimeMs).catch(() => 0);
    if (age > LOCK_STALE_MS) await unlink(lock).catch(() => {});
    return;
  }
  try {
    const again = await stat(file).then((s) => s.size).catch(() => 0);
    if (again >= maxFileBytes) await rename(file, path.join(path.dirname(file), AUDIT_FILE_OLD));
  } finally {
    await unlink(lock).catch(() => {});
  }
}

/** The platform log keeps the event when the file can't (no customer data in it), within a per-minute budget. */
function fallback(err: unknown, line: string, now: number) {
  if (now - printing.windowStart >= 60_000) {
    if (printing.skipped) console.error(`[admin-audit] ${printing.skipped} more lines could not be written and were not printed`);
    Object.assign(printing, { windowStart: now, printed: 0, skipped: 0 });
  }
  if (printing.printed >= CONSOLE_PER_MINUTE) {
    printing.skipped++;
    return;
  }
  printing.printed++;
  console.error("[admin-audit] could not write:", (err as Error).message, line);
}

export async function audit(event: AuditEvent, dir = env.dataDir, now = Date.now()): Promise<void> {
  // This event's own kind first: when its minute has passed, its line carries the count itself.
  const suppressed = throttle(event, now);
  const lines = dueSummaries(now);
  if (suppressed !== undefined) {
    lines.push(JSON.stringify({ at: new Date(now).toISOString(), ...event, detail: event.detail?.slice(0, 300), suppressed: suppressed || undefined }));
  }
  if (!lines.length) return;
  try {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const file = path.join(dir, AUDIT_FILE);
    await rotateIfFull(file);
    await appendFile(file, lines.map((l) => l + "\n").join(""), { mode: 0o600 });
    await chmod(file, 0o600).catch(() => {});
  } catch (err) {
    for (const line of lines) fallback(err, line, now);
  }
}
