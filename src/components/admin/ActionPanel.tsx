"use client";
import { useRef, useState } from "react";
import { ACTION_LABEL, nextRequestId, type AdminAction } from "@/lib/adminActions";

const EXPLAIN: Record<AdminAction, string> = {
  prepare: "Durum 'Hazırlanıyor' (processing) olur.",
  bacs_paid: "Havale/EFT hesabınıza geçtiyse: durum 'Hazırlanıyor' (processing) olur.",
  shipped: "Müşteriye kargo firması ve takip numarasıyla bir e-posta notu gider, durum 'Tamamlandı' (completed) olur.",
  cancel: "Durum 'İptal edildi' (cancelled) olur. Para iadesi YAPILMAZ: kartla ödenmiş siparişin iadesini iyzico panelinden yapın.",
};

const newRequestId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}${Math.random()}`).replace(/[^A-Za-z0-9]/g, "").slice(0, 40);

export function ActionPanel({ orderId, status, actions, carriers, csrf }: { orderId: string; status: string; actions: AdminAction[]; carriers: { id: string; label: string }[]; csrf: string }) {
  const [open, setOpen] = useState<AdminAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [carrier, setCarrier] = useState("");
  // One id per attempt: a double click (or a retry after a lost answer) is answered once; after a refusal a new id is made.
  const requestId = useRef(newRequestId());

  function choose(a: AdminAction) {
    setOpen(a);
    setResult(null);
    requestId.current = newRequestId();
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!open || busy) return;
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/yonetim/api/islem", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-csrf-token": csrf },
        credentials: "same-origin",
        body: JSON.stringify({
          action: open,
          orderId,
          expectedStatus: status,
          requestId: requestId.current,
          carrier: form.get("carrier") ?? undefined,
          carrierOther: form.get("carrierOther") ?? undefined,
          tracking: form.get("tracking") ?? undefined,
          reason: form.get("reason") ?? undefined,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (res.ok) {
        setResult({ ok: true, text: body.message ?? "Tamam." });
        setTimeout(() => window.location.reload(), 1200);
        return;
      }
      setResult({ ok: false, text: body.error ?? "İşlem yapılamadı." });
      // The server answered "no": pressing the button again is a new attempt, not a replay of this one.
      requestId.current = nextRequestId(requestId.current, "refused", newRequestId);
    } catch {
      // No answer: the request may still have gone through, so a retry keeps the same id and is answered once.
      requestId.current = nextRequestId(requestId.current, "none", newRequestId);
      setResult({ ok: false, text: "Bağlantı kurulamadı. Sayfayı yenileyip durumu kontrol edin, sonra tekrar deneyin." });
    }
    setBusy(false);
  }

  return (
    <section className="card mt-5 p-5" aria-labelledby="actions-title">
      <h2 id="actions-title" className="eyebrow">
        İşlemler
      </h2>
      <p className="admin-note mt-3" data-tone="warn">
        Sentos da aynı siparişin durumunu değiştirebilir. Sayfa açıldıktan sonra durum değiştiyse işlem yapılmaz; sayfayı yenileyin.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {actions.map((a) => (
          <button key={a} type="button" className={`btn ${a === "cancel" ? "btn-ghost" : "btn-night"}`} onClick={() => choose(a)} aria-pressed={open === a}>
            {ACTION_LABEL[a]}
          </button>
        ))}
      </div>

      {open && (
        <form onSubmit={submit} className="mt-5 grid gap-3 rounded-2xl border border-line p-4">
          <p className="font-semibold">{ACTION_LABEL[open]}: emin misiniz?</p>
          <p className="text-sm text-ink-2">{EXPLAIN[open]}</p>
          {open === "shipped" && (
            <>
              <label className="grid gap-1 text-sm font-medium">
                Kargo firması
                <select className="input" name="carrier" required value={carrier} onChange={(e) => setCarrier(e.target.value)}>
                  <option value="" disabled>
                    Seçin
                  </option>
                  {carriers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              {carrier === "diger" && (
                <label className="grid gap-1 text-sm font-medium">
                  Firma adı
                  <input className="input" name="carrierOther" required minLength={2} maxLength={40} />
                </label>
              )}
              <label className="grid gap-1 text-sm font-medium">
                Takip numarası
                <input className="input" name="tracking" required minLength={5} maxLength={40} pattern="[A-Za-z0-9\- ]{5,40}" inputMode="text" autoComplete="off" />
              </label>
            </>
          )}
          {open === "cancel" && (
            <label className="grid gap-1 text-sm font-medium">
              İptal nedeni
              <textarea className="input" name="reason" required minLength={3} maxLength={300} rows={2} />
            </label>
          )}
          {result && (
            <p role="status" className="admin-note" data-tone={result.ok ? "ok" : "error"}>
              {result.text}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={`btn ${open === "cancel" ? "btn-primary bg-red hover:bg-red" : "btn-primary"}`} disabled={busy || result?.ok}>
              {busy ? "Yapılıyor…" : `Evet, ${ACTION_LABEL[open].toLocaleLowerCase("tr-TR")}`}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(null)} disabled={busy}>
              Vazgeç
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
