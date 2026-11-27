import { NextResponse } from "next/server";
import { bodyErrorResponse, clientIp, guardRequest, isBot, readJson } from "@/lib/security";
import { saveLead } from "@/lib/leads";
import { plain } from "@/lib/text";
import { env } from "@/lib/env";
import { CONSENT_VERSION } from "@/lib/legalCopy";

/**
 * Maxycell Privé invitation requests. Stored locally and/or forwarded to MEMBERSHIP_WEBHOOK_URL (CRM, Mailchimp, Zapier…).
 * The e-mail is collected for commercial messages, so the request must carry an explicit consent (`consent: true`);
 * the proof (time, text version, IP, browser) is stored with the record.
 */
export async function POST(req: Request) {
  const blocked = guardRequest(req, { scope: "membership", limit: 5, maxBytes: 4_000 });
  if (blocked) return blocked;
  let body: { name?: unknown; email?: unknown; website?: unknown; consent?: unknown };
  try {
    body = (await readJson(req, 4_000)) as typeof body;
  } catch (err) {
    return bodyErrorResponse(err);
  }
  if (isBot(body)) return NextResponse.json({ ok: true }); // quietly swallow
  const email = plain(body.email, 120).toLowerCase();
  const name = plain(body.name, 80);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ error: "Geçerli bir e-posta girin." }, { status: 422 });
  if (body.consent !== true) return NextResponse.json({ error: "Davet listesine katılmak için ticari elektronik ileti onayını işaretleyin." }, { status: 422 });

  const now = new Date().toISOString();
  await saveLead(
    "members",
    {
      name,
      email,
      createdAt: now,
      source: "prive-landing",
      consent: true,
      consentAt: now,
      consentVersion: CONSENT_VERSION,
      consentIp: clientIp(req),
      consentUserAgent: plain(req.headers.get("user-agent"), 200),
    },
    env.membershipWebhook,
  );
  return NextResponse.json({ ok: true }, { status: 201 });
}
