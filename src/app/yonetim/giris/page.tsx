import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentSession } from "@/lib/adminAuth";
import { LoginForm } from "@/components/admin/LoginForm";
import { Logo } from "@/components/Logo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Giriş" };

export default async function Page() {
  if (await currentSession()) redirect("/yonetim");
  return (
    <main id="admin-main" className="admin-login">
      <div className="w-full max-w-sm">
        <div className="admin-brand justify-center">
          <Logo href="/yonetim/giris" label="Maxycell yönetim girişi" />
          <span className="admin-brand-tag">Yönetim</span>
        </div>
        <div className="card mt-6 p-6 sm:p-7">
          <h1 className="text-2xl font-semibold tracking-tight">Giriş</h1>
          <p className="mt-1 text-sm text-muted">Siparişleri görmek için e-posta ve şifrenizle giriş yapın.</p>
          <LoginForm />
        </div>
        <p className="mt-6 text-center text-xs text-muted">Yalnızca mağaza sahibi içindir. Her giriş kayda geçer.</p>
      </div>
    </main>
  );
}
