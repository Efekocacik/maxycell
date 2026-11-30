"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export function LogoutButton({ csrf }: { csrf: string }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function logout() {
    setBusy(true);
    await fetch("/yonetim/api/cikis", { method: "POST", headers: { "x-csrf-token": csrf }, credentials: "same-origin" }).catch(() => undefined);
    router.replace("/yonetim/giris");
    router.refresh();
  }
  return (
    <button type="button" className="btn btn-ghost px-4 py-2 text-sm" onClick={logout} disabled={busy}>
      Çıkış
    </button>
  );
}
