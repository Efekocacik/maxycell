"use client";
import { useEffect } from "react";
import Link from "next/link";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="container-x py-24 text-center">
      <p className="label-mono">Hata</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Bir şeyler ters gitti</h1>
      <p className="mt-3 text-muted">Sayfa yüklenirken beklenmeyen bir hata oluştu. {error.digest && <span className="font-mono text-xs">({error.digest})</span>}</p>
      <div className="mt-8 flex justify-center gap-3">
        <button type="button" onClick={reset} className="btn btn-primary">Tekrar dene</button>
        <Link href="/" className="btn btn-ghost">Ana sayfa</Link>
      </div>
    </div>
  );
}
