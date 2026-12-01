import { statusLabel, statusTone, type PaidState } from "@/lib/adminView";
import type { StoreCapability } from "@/lib/wooAdmin";
import { Logo } from "@/components/Logo";
import { AdminNavLinks } from "./AdminNavLinks";
import { LogoutButton } from "./LogoutButton";

/**
 * The owner panel's own frame: a sidebar on wide screens (logo, sections, who is signed in, Çıkış), a top bar and a
 * bottom tab bar on phones. Nothing of the storefront (header, footer, cart, intro) is ever rendered here.
 */
export function AdminShell({ email, csrf, children }: { email: string; csrf: string; children: React.ReactNode }) {
  return (
    <div className="admin-shell" data-testid="admin-shell">
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-black">
        İçeriğe geç
      </a>
      <aside className="admin-side">
        <div className="admin-brand">
          <Logo href="/yonetim" label="Maxycell yönetim: özet" />
          <span className="admin-brand-tag">Yönetim</span>
        </div>
        <nav aria-label="Yönetim" className="mt-8">
          <AdminNavLinks variant="side" />
        </nav>
        <div className="admin-side-foot">
          <p className="truncate text-xs text-muted" title={email} data-testid="admin-user">
            {email}
          </p>
          <LogoutButton csrf={csrf} />
        </div>
      </aside>
      <header className="admin-topbar">
        <div className="admin-brand">
          <Logo href="/yonetim" label="Maxycell yönetim: özet" />
          <span className="admin-brand-tag">Yönetim</span>
        </div>
        <LogoutButton csrf={csrf} />
      </header>
      <main id="admin-main" className="admin-main">
        {children}
      </main>
      <nav aria-label="Yönetim" className="admin-tabbar">
        <AdminNavLinks variant="bar" />
      </nav>
    </div>
  );
}

/** Page heading row: the title, an optional line under it, and optional actions on the right. */
export function AdminHeading({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
      </div>
      {children}
    </div>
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
