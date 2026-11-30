"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export function LoginForm() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/yonetim/api/giris", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
        credentials: "same-origin",
      });
      if (res.ok) {
        // The server renders the list with the new cookie.
        router.replace("/yonetim");
        router.refresh();
        return;
      }
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? "Giriş yapılamadı.");
    } catch {
      setError("Bağlantı kurulamadı, tekrar deneyin.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="card mt-6 grid gap-4 p-5" noValidate>
      <label className="grid gap-1.5 text-sm font-medium">
        E-posta
        <input className="input" name="email" type="email" autoComplete="username" required maxLength={120} />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Şifre
        <input className="input" name="password" type="password" autoComplete="current-password" required maxLength={200} />
      </label>
      {error && (
        <p role="alert" className="admin-note" data-tone="error">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy ? "Giriş yapılıyor…" : "Giriş yap"}
      </button>
    </form>
  );
}
