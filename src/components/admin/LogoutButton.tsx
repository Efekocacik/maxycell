"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export function LogoutButton({ csrf, label = "Çıkış" }: { csrf: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function logout() {
    setBusy(true);
    await fetch("/yonetim/api/cikis", { method: "POST", headers: { "x-csrf-token": csrf }, credentials: "same-origin" }).catch(() => undefined);
    router.replace("/yonetim/giris");
    router.refresh();
  }
  return (
    <button type="button" className="fy-ghost fy-focus inline-flex h-10 flex-none items-center rounded-full px-4 text-sm font-medium disabled:opacity-60" onClick={logout} disabled={busy}>
      {label}
    </button>
  );
}
