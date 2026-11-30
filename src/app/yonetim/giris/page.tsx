import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentSession } from "@/lib/adminAuth";
import { LoginForm } from "@/components/admin/LoginForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Giriş" };

export default async function Page() {
  if (await currentSession()) redirect("/yonetim");
  return (
    <div className="mx-auto max-w-sm">
      <p className="eyebrow">Maxycell yönetim</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Giriş</h1>
      <p className="mt-2 text-sm text-muted">Siparişleri görmek için e-posta ve şifrenizle giriş yapın.</p>
      <LoginForm />
    </div>
  );
}
