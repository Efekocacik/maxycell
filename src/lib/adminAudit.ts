import "server-only";
import { appendFile, chmod, mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { env } from "./env";

/**
 * Who did what on the owner screen: <DATA_DIR>/admin-audit.jsonl (mode 0600), one line per event.
 * Logins (success and failure), logouts and every order action with its result. Never a password, a token or customer data.
 */
export const AUDIT_FILE = "admin-audit.jsonl";
/** `who` of a failed login whose e-mail field is not an owner account (the text typed there may be a password). */
export const UNKNOWN_WHO = "(bilinmeyen)";
const MAX_FILE_BYTES = 20 * 1024 * 1024;

export interface AuditEvent {
  who: string;
  action: string;
  order?: string;
  result: string;
  detail?: string;
  ip?: string;
}

export async function audit(event: AuditEvent, dir = env.dataDir): Promise<void> {
  const line = JSON.stringify({ at: new Date().toISOString(), ...event, detail: event.detail?.slice(0, 300) }) + "\n";
  try {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const file = path.join(dir, AUDIT_FILE);
    const size = await stat(file).then((s) => s.size).catch(() => 0);
    if (size >= MAX_FILE_BYTES) throw new Error("audit log is full");
    await appendFile(file, line, { mode: 0o600 });
    await chmod(file, 0o600).catch(() => {});
  } catch (err) {
    // The platform log keeps the event when the file can't (no customer data in it).
    console.error("[admin-audit] could not write:", (err as Error).message, line.trim());
  }
}
