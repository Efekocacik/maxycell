import { NextResponse } from "next/server";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { guardRequest, isBot } from "@/lib/security";

interface Member { name: string; email: string; createdAt: string; source: string }

async function dataFile() {
  for (const dir of [path.join(process.cwd(), ".data"), path.join(os.tmpdir(), "maxycell-data")]) {
    try {
      await mkdir(dir, { recursive: true });
      return path.join(dir, "members.json");
    } catch {
      /* next */
    }
  }
  return null;
}

/** Maxycell Privé invitation requests. Stored locally and/or forwarded to MEMBERSHIP_WEBHOOK_URL (CRM, Mailchimp, Zapier…). */
export async function POST(req: Request) {
  const blocked = guardRequest(req, { scope: "membership", limit: 5, maxBytes: 4_000 });
  if (blocked) return blocked;
  let body: { name?: unknown; email?: unknown; website?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }
  if (isBot(body)) return NextResponse.json({ ok: true }); // quietly swallow
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase().slice(0, 120) : "";
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 80) : "";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ error: "Geçerli bir e-posta girin." }, { status: 422 });

  const member: Member = { name, email, createdAt: new Date().toISOString(), source: "prive-landing" };
  const file = await dataFile();
  if (file) {
    try {
      const list: Member[] = JSON.parse(await readFile(file, "utf8").catch(() => "[]"));
      if (!list.some((m) => m.email === email)) list.push(member);
      await writeFile(file, JSON.stringify(list, null, 2));
    } catch (err) {
      console.error("[membership] store failed", err);
    }
  }
  const hook = process.env.MEMBERSHIP_WEBHOOK_URL;
  if (hook) {
    try {
      await fetch(hook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(member) });
    } catch (err) {
      console.error("[membership] webhook failed", err);
    }
  }
  console.info("[membership] new request", email);
  return NextResponse.json({ ok: true }, { status: 201 });
}
