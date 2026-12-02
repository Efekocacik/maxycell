import { statusLabel, statusTone, type PaidState } from "@/lib/adminView";
import type { StoreCapability } from "@/lib/wooAdmin";
import { ViewHead } from "@/components/ui/fernly-project-dashboard";

/** Page heading row: the title (rising letters), an optional line under it, and optional actions on the right. */
export function AdminHeading({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <ViewHead title={title} sub={sub}>
      {children}
    </ViewHead>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const tone = statusTone(status);
  return (
    <span className="status-badge" data-tone={tone} title={tone === "other" ? `Mağazadaki durum: ${status}` : status}>
      {statusLabel(status)}
    </span>
  );
}

/** Card orders only: was the money taken? */
export function PaidChip({ paid }: { paid?: PaidState }) {
  if (!paid) return null;
  if (paid === "paid") return <span className="chip chip-green">Ödeme alındı</span>;
  if (paid === "waiting") return <span className="chip chip-amber">Ödeme bekliyor</span>;
  return (
    <span className="chip chip-amber" title="Kart ödemesi mağazanın sayfasında yapılır; sonuç mağaza anahtarı olmadan görülemez.">
      Ödeme: bilinmiyor
    </span>
  );
}

/** What the screen can and cannot do with the current store key, in plain words. */
export function StoreBanner({ cap, compact = false }: { cap: StoreCapability; compact?: boolean }) {
  if (!cap.configured && compact) {
    return (
      <p className="admin-note mt-5" data-tone="warn" data-testid="no-key-banner">
        <strong>Mağaza anahtarı yok:</strong> durumlar siparişin verildiği andaki kayıttan; kart ödemesinin alınıp alınmadığı görünmez, butonlar kapalı (kurulum: <code>docs/yonetim.md</code>).
      </p>
    );
  }
  if (!cap.configured) {
    return (
      <p className="admin-note mt-5" data-tone="warn" data-testid="no-key-banner">
        Bu liste sitenin kendi sipariş kaydından gelir: durum, siparişin <strong>verildiği andaki</strong> durumdur. Güncel durum, kart ödemesinin alınıp alınmadığı ve
        işlem butonları için teknokalite.com&apos;da bir WooCommerce REST anahtarı oluşturup ayar dosyasına <code>WOO_ADMIN_KEY</code> / <code>WOO_ADMIN_SECRET</code> olarak
        eklemek gerekir (adımlar: <code>docs/yonetim.md</code>).
      </p>
    );
  }
  if (cap.read === "denied") {
    return (
      <p className="admin-note mt-5" data-tone="error">
        Mağaza anahtarı reddedildi (iptal edilmiş ya da yetkisiz). Güncel durum gösterilemiyor; teknokalite&apos;de anahtarı kontrol edin.
      </p>
    );
  }
  if (cap.read === "error") {
    return (
      <p className="admin-note mt-5" data-tone="warn">
        Mağazaya şu an ulaşılamadı; durumlar sitenin kaydından gösteriliyor.
      </p>
    );
  }
  if (cap.writeDenied) {
    return (
      <p className="admin-note mt-5" data-tone="warn">
        Anahtar yalnızca <strong>okuma</strong> izinli: durumlar güncel, ama butonlar kapalı. İşlem için teknokalite&apos;de Okuma/Yazma izinli bir anahtar oluşturun.
      </p>
    );
  }
  if (!cap.write) {
    return (
      <p className="admin-note mt-5">
        Durumlar mağazadan güncel okunuyor. İşlem butonları kapalı (açmak için Okuma/Yazma anahtarı ve <code>WOO_ADMIN_WRITE=1</code>).
      </p>
    );
  }
  return null;
}
