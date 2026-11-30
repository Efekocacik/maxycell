import Link from "next/link";
import { statusLabel, statusTone } from "@/lib/adminView";
import type { StoreCapability } from "@/lib/wooAdmin";
import { LogoutButton } from "./LogoutButton";

export function AdminNav({ email, csrf, tab }: { email: string; csrf: string; tab: "orders" | "prices" }) {
  const tabClass = (on: boolean) => `rounded-full px-4 py-2 text-sm font-medium ${on ? "bg-ink text-white" : "text-ink-2 hover:bg-surface-2"}`;
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
      <nav aria-label="Yönetim" className="flex gap-1">
        <Link href="/yonetim" className={tabClass(tab === "orders")} aria-current={tab === "orders" ? "page" : undefined}>
          Siparişler
        </Link>
        <Link href="/yonetim/fiyat" className={tabClass(tab === "prices")} aria-current={tab === "prices" ? "page" : undefined}>
          Fiyat kontrol
        </Link>
      </nav>
      <div className="flex items-center gap-3 text-sm text-muted">
        <span className="hidden sm:inline">{email}</span>
        <LogoutButton csrf={csrf} />
      </div>
    </header>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const tone = statusTone(status);
  const cls = tone === "plain" ? "chip" : `chip chip-${tone}`;
  return (
    <span className={cls} title={status}>
      {statusLabel(status)}
    </span>
  );
}

/** What the screen can and cannot do with the current store key, in plain words. */
export function StoreBanner({ cap }: { cap: StoreCapability }) {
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
