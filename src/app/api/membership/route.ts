import { NextResponse } from "next/server";
import { guardRequest, isBot } from "@/lib/security";
import { saveLead } from "@/lib/leads";
import { plain } from "@/lib/text";
import { env } from "@/lib/env";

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
  const email = plain(body.email, 120).toLowerCase();
  const name = plain(body.name, 80);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ error: "Geçerli bir e-posta girin." }, { status: 422 });

  await saveLead("members", { name, email, createdAt: new Date().toISOString(), source: "prive-landing" }, env.membershipWebhook);
  return NextResponse.json({ ok: true }, { status: 201 });
}
