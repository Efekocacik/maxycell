"use client";
import { ArrowUp } from "lucide-react";

export function BackToTop() {
  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      className="inline-flex min-h-11 items-center gap-1.5 text-white/75 transition-colors hover:text-white"
    >
      Başa dön <ArrowUp size={14} />
    </button>
  );
}
