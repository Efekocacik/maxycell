import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { env } from "./env";

/**
 * Keeps a form submission (dealer application, invitation request …) where the shop owner can find it:
 *  - appended to <DATA_DIR>/<kind>.json (durable on a server or Docker volume; on Vercel the disk is temporary)
 *  - forwarded as JSON to a webhook (Google Sheets / Apps Script, Zapier, Make …) when one is configured
 * When neither is durable the lead is written to the platform log, so it is never silently dropped.
 */
export async function saveLead(kind: string, record: object, webhook: string | undefined): Promise<{ file: boolean; webhook: boolean }> {
  let file = false;
  for (const dir of [env.dataDir, path.join(os.tmpdir(), "maxycell-data")]) {
    try {
      await mkdir(dir, { recursive: true });
      const target = path.join(dir, `${kind}.json`);
      const list: object[] = JSON.parse(await readFile(target, "utf8").catch(() => "[]"));
      list.push(record);
      await writeFile(target, JSON.stringify(list, null, 2));
      file = dir === env.dataDir;
      break;
    } catch {
      /* next folder */
    }
  }
  let hooked = false;
  if (webhook) {
    try {
      const res = await fetch(webhook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: kind, ...record }), signal: AbortSignal.timeout(8000) });
      hooked = res.ok;
      if (!res.ok) console.error(`[${kind}] webhook answered`, res.status);
    } catch (err) {
      console.error(`[${kind}] webhook failed`, (err as Error).message);
    }
  }
  if (!hooked && !(file && env.dataDirIsCustom) && env.production) {
    console.warn(`[${kind}] no durable destination (set DEALER_WEBHOOK_URL or DATA_DIR); lead kept in log only:`, JSON.stringify(record));
  }
  return { file, webhook: hooked };
}
