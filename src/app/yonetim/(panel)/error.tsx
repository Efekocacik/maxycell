"use client";
import { useEffect } from "react";

/** An owner page failed (e.g. the order log could not be read): shown inside the panel, with a retry. */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="admin-note mt-6" data-tone="error" role="alert">
      <p className="font-semibold">Sayfa yüklenemedi.</p>
      <p className="mt-1">Birazdan tekrar deneyin. {error.digest && <span className="font-mono text-xs">({error.digest})</span>}</p>
      <button type="button" className="btn btn-night mt-4" onClick={reset}>
        Tekrar dene
      </button>
    </div>
  );
}
