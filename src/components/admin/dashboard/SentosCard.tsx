"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Send, Warehouse } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/fernly-project-dashboard";
import type { SentosPanel } from "@/lib/sentos";

type Result = { tone: "ok" | "warn"; text: string };

const fmt = (iso?: string) =>
  iso ? new Date(iso).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

function Line({ k, v, tone }: { k: string; v: string; tone: "ok" | "warn" | "off" }) {
  return (
    <li className="flex items-start gap-3 py-2.5">
      <span
        className={`mt-1.5 h-2.5 w-2.5 flex-none rounded-full ${tone === "ok" ? "bg-[var(--fy-600)]" : tone === "warn" ? "bg-[#d68c14]" : "bg-[var(--fy-hatch)]"}`}
        aria-label={tone === "ok" ? "tamam" : tone === "warn" ? "dikkat" : "kapalı"}
      />
      <span className="min-w-0 flex-1">
        <span className="block text-[14.5px] font-semibold">{k}</span>
        <span className="mt-0.5 block text-[13.5px] text-muted-foreground">{v}</span>
      </span>
    </li>
  );
}

/**
 * Ayarlar → Sentos: is the connection set up, which sales channel the site's orders go to, is sending switched on,
 * and what the last run did. Two buttons: find/create the "Maxycell" channel, and send what is waiting now.
 */
export function SentosCard({ csrf, s }: { csrf: string; s: SentosPanel }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"kanal" | "gonder" | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const run = async (action: "kanal" | "gonder") => {
    setBusy(action);
    try {
      const res = await fetch("/yonetim/api/sentos", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-csrf-token": csrf },
        credentials: "same-origin",
        body: JSON.stringify({ action }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      setResult(res.ok ? { tone: "ok", text: data.message ?? "Tamam." } : { tone: "warn", text: data.error ?? "İşlem yapılamadı." });
      router.refresh();
    } catch {
      setResult({ tone: "warn", text: "Sunucuya ulaşılamadı; bağlantıyı kontrol edip tekrar deneyin." });
    } finally {
      setBusy(null);
    }
  };

  const connected = s.configured && s.connection === "ok";
  const canSend = connected && s.push && s.storeKey && Boolean(s.channel);

  return (
    <Card label="Sentos" className="md:col-span-2" testId="sentos-card">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-[12px] bg-[var(--fy-soft)] text-[var(--fy-text)]">
          <Warehouse className="h-5 w-5" strokeWidth={1.8} />
        </span>
        <CardTitle>Sentos siparişleri</CardTitle>
      </div>
      <p className="mt-3 max-w-[64ch] text-[13.5px] leading-[1.55] text-muted-foreground">
        Açıkken sitenin ödenmiş ve kapıda ödemeli siparişleri Sentos&apos;a ayrı bir <strong>Maxycell</strong> satış kanalı olarak &quot;Onay bekliyor&quot;
        durumunda düşer; mağazada iptal edilen sipariş Sentos&apos;ta da iptal edilir ve stok geri eklenir. Her sipariş bir kez gönderilir.
      </p>
      <ul className="mt-2 divide-y divide-[var(--border)]">
        <Line
          k={`Bağlantı${s.host ? ` (${s.host})` : ""}`}
          v={
            !s.configured
              ? "Tanımlı değil: SENTOS_URL, SENTOS_API_KEY ve SENTOS_API_SECRET sunucudaki ayar dosyasına eklenmeli (Sentos → Hesabım)."
              : s.connection === "ok"
                ? "Sentos anahtarı kabul etti."
                : s.connection === "denied"
                  ? "Sentos anahtarı reddetti: Hesabım'daki API Key / API Secret ve hesapta API eklentisinin açık olduğunu kontrol edin."
                  : "Sentos'a şu an ulaşılamıyor."
          }
          tone={!s.configured ? "off" : s.connection === "ok" ? "ok" : "warn"}
        />
        <Line
          k="Satış kanalı"
          v={s.channel ? `${s.channel.name ?? "Kanal"} #${s.channel.id}${s.channel.fromSettings ? " (ayar dosyasından)" : ""}` : "Seçilmedi: aşağıdaki düğme Sentos'ta \"Maxycell\" kanalını bulur ya da açar."}
          tone={s.channel ? "ok" : "off"}
        />
        <Line
          k="Sipariş gönderimi"
          v={
            !s.push
              ? "Kapalı (SENTOS_ORDER_PUSH=1 değil). Açmadan önce docs/sentos.md'deki deneme adımını yapın: mağaza bağlantısı aynı siparişi zaten çekiyorsa çift kayıt olur."
              : !s.storeKey
                ? "Açık ama mağaza anahtarı (WOO_ADMIN_KEY) yok: siparişler mağazadan okunamıyor."
                : `Açık${s.since ? `; ${fmt(s.since)} sonrası siparişler` : ""}. Gönderilen: ${s.sent}${s.cancelled ? `, Sentos'ta iptal edilen: ${s.cancelled}` : ""}.`
          }
          tone={!s.push ? "off" : s.storeKey ? "ok" : "warn"}
        />
        {s.lastRun ? <Line k={`Son çalışma (${fmt(s.lastRun.at)})`} v={s.lastRun.message} tone={s.lastRun.ok ? "ok" : "warn"} /> : null}
      </ul>
      {s.stateError ? (
        <p className="mt-3 rounded-[12px] bg-panel p-3 text-[13px] text-[#b45309]">
          Sentos kayıt dosyası okunamadı: gönderim, dosya düzelene kadar hiçbir şey göndermez (çift kayıt olmasın diye). Sunucudaki veri klasörünü kontrol edin.
        </p>
      ) : null}
      {s.problems.length ? (
        <div className="mt-3 rounded-[12px] bg-panel p-3 text-[13px]" data-testid="sentos-problems">
          <p className="font-semibold">Bakılması gereken siparişler</p>
          <ul className="mt-1.5 space-y-1 text-muted-foreground">
            {s.problems.map((p) => (
              <li key={p.id}>
                teknokalite #{p.id}: {p.reason}
                {p.kind === "stuck"
                  ? ` — 3 kez kabul edilmedi. Önce Sentos'ta MXY-${p.id} var mı bakın; yoksa düzeltip elle girin.`
                  : p.kind === "uncertain"
                    ? " — yanıt alınamadı; Sentos'ta olabilir. Bir sonraki çalışmada yeniden denenir (Sentos aynı siparişi ikinci kez kabul etmez)."
                    : p.kind === "cancel"
                      ? ` — iptal Sentos'ta yapılamadı; MXY-${p.id} siparişini Sentos'ta kontrol edin.`
                      : p.kind === "byHand"
                        ? ` — site bu siparişi Sentos'ta kendisi iptal edemiyor (Sentos sipariş numarası bilinmiyor ya da iptal 3 kez kabul edilmedi). MXY-${p.id} siparişini Sentos'ta elle iptal edin.`
                        : p.kind === "unlisted"
                          ? ` — bu durum mağazanın sipariş listesinde görünmüyor; site siparişe günde bir kez yeniden bakar ve mağazada iptal, iade edilir, çöpe atılır ya da silinirse Sentos'ta da iptal eder. Şimdilik Sentos'ta iptal edilmedi; kargodaysa bir şey yapmanız gerekmez.`
                          : " — yeniden denenecek."}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {!s.channel || !s.channel.fromSettings ? (
          <button
            type="button"
            onClick={() => run("kanal")}
            disabled={!connected || busy !== null || Boolean(s.channel)}
            className="fy-focus inline-flex h-11 items-center gap-2 rounded-full bg-panel px-5 text-[14.5px] font-medium shadow-[inset_0_0_0_1.5px_var(--border)] disabled:cursor-not-allowed disabled:opacity-55"
          >
            {busy === "kanal" ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Warehouse className="h-4 w-4" aria-hidden="true" />}
            {s.channel ? "Kanal seçili" : "Kanalı oluştur"}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => run("gonder")}
          disabled={!canSend || busy !== null}
          className="fy-primary fy-focus inline-flex h-11 items-center gap-2 rounded-full px-5 text-[14.5px] font-medium disabled:cursor-not-allowed disabled:opacity-55"
        >
          {busy === "gonder" ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
          {busy === "gonder" ? "Gönderiliyor…" : "Bekleyenleri şimdi gönder"}
        </button>
      </div>
      <p role="status" aria-live="polite" className={`mt-3 text-[13.5px] ${result?.tone === "warn" ? "text-[#b45309]" : "text-foreground"}`}>
        {result?.text ?? ""}
      </p>
    </Card>
  );
}
