import "server-only";
import { appendFile, mkdir, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { env } from "./env";
import { sheetSafeRecord } from "./text";

/** A lead file stops growing here (a flood of fake sign-ups must not fill the hosting disk). ~20,000 applications. */
const MAX_FILE_BYTES = 8 * 1024 * 1024;

/**
 * Keeps a form submission (dealer application, invitation request …) where the shop owner can find it:
 *  - appended as one JSON line to <DATA_DIR>/<kind>.jsonl (durable on a server or Docker volume; on Vercel the disk is temporary).
 *    Appending a line is atomic for small writes, so simultaneous submissions can't overwrite each other.
 *  - forwarded as JSON to a webhook (Google Sheets / Apps Script, Zapier, Make …) when one is configured,
 *    with spreadsheet-formula characters neutralised.
 * When neither is durable the lead is written to the platform log, so it is never silently dropped.
 */
export async function saveLead(kind: string, record: object, webhook: string | undefined): Promise<{ file: boolean; webhook: boolean }> {
  let file = false;
  for (const dir of [env.dataDir, path.join(os.tmpdir(), "maxycell-data")]) {
    try {
      await mkdir(dir, { recursive: true, mode: 0o700 });
      const target = path.join(dir, `${kind}.jsonl`);
      const size = await stat(target).then((s) => s.size).catch(() => 0);
      if (size < MAX_FILE_BYTES) await appendFile(target, JSON.stringify(record) + "\n", { mode: 0o600 });
      else console.error(`[${kind}] lead file is full (${MAX_FILE_BYTES} bytes); entry not stored`);
      file = dir === env.dataDir && size < MAX_FILE_BYTES;
      break;
    } catch {
      /* next folder */
    }
  }
  let hooked = false;
  if (webhook) {
    try {
      const res = await fetch(webhook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: kind, ...sheetSafeRecord(record) }), signal: AbortSignal.timeout(8000) });
      hooked = res.ok;
      if (!res.ok) console.error(`[${kind}] webhook answered`, res.status);
    } catch (err) {
      console.error(`[${kind}] webhook failed`, (err as Error).message);
    }
  }
  // Never the record itself: personal data in stderr.log would be kept forever and end up in support tickets.
  if (!hooked && !(file && env.dataDirIsCustom) && env.production) {
    console.warn(`[${kind}] lead ${file ? "stored only in the app folder (.data, lost on the next update)" : "NOT stored anywhere"}; set DATA_DIR or a webhook`);
  }
  return { file, webhook: hooked };
}
