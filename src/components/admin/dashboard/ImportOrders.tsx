"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { History, LoaderCircle } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/fernly-project-dashboard";

type Result = { tone: "ok" | "warn"; text: string; nextAfter?: string };

/**
 * Ayarlar → "Geçmiş siparişler": copies the orders this site placed on teknokalite before the panel's log existed.
 * Read-only on the store and safe to press again (orders already in the panel are skipped). When the store has more
 * pages than one run reads, the answer carries where to go on and the button continues from there.
 */
export function ImportOrders({ csrf, enabled }: { csrf: string; enabled: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const run = async () => {
    setBusy(true);
    try {
      const res = await fetch("/yonetim/api/aktar", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-csrf-token": csrf },
        credentials: "same-origin",
        body: JSON.stringify(result?.nextAfter ? { after: result.nextAfter } : {}),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string; added?: number; more?: boolean; nextAfter?: string };
      if (res.ok) {
        setResult({ tone: "ok", text: data.message ?? "Tamam.", nextAfter: data.more ? data.nextAfter : undefined });
        if (data.added) router.refresh();
      } else {
        setResult({ tone: "warn", text: data.error ?? "Aktarım yapılamadı." });
      }
    } catch {
      setResult({ tone: "warn", text: "Sunucuya ulaşılamadı; bağlantıyı kontrol edip tekrar deneyin." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card label="Geçmiş siparişler" className="md:col-span-2" testId="import-orders">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-[12px] bg-[var(--fy-soft)] text-[var(--fy-text)]">
          <History className="h-5 w-5" strokeWidth={1.8} />
        </span>
        <CardTitle>Geçmiş siparişler</CardTitle>
      </div>
      <p className="mt-3 max-w-[62ch] text-[13.5px] leading-[1.55] text-muted-foreground">
        Panel kaydı tutulmadan önce bu siteden verilmiş siparişleri teknokalite&apos;den okuyup panele ekler. Yalnızca bu siteden gelen siparişler alınır
        (sitenin her siparişe yazdığı sözleşme onayı satırından tanınır); teknokalite&apos;nin kendi müşterileri alınmaz. Mağazada hiçbir şey değişmez,
        tekrar basmak güvenlidir.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={run}
          disabled={!enabled || busy}
          className="fy-primary fy-focus inline-flex h-11 items-center gap-2 rounded-full px-5 text-[14.5px] font-medium disabled:cursor-not-allowed disabled:opacity-55"
        >
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <History className="h-4 w-4" aria-hidden="true" />}
          {busy ? "Aktarılıyor…" : result?.nextAfter ? "Kalanları aktar" : "Mağazadan aktar"}
        </button>
        {!enabled ? <span className="text-[13px] text-[var(--fy-faint)]">Önce mağaza anahtarı (WOO_ADMIN_KEY, Okuma izni yeterli) eklenmeli.</span> : null}
      </div>
      <p role="status" aria-live="polite" className={`mt-3 text-[13.5px] ${result?.tone === "warn" ? "text-[#b45309]" : "text-foreground"}`}>
        {result?.text ?? ""}
      </p>
    </Card>
  );
}
