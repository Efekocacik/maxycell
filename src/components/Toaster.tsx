"use client";
import { useEffect, useRef } from "react";
import { gsap } from "@/lib/gsap";
import { CheckCircle2, Info, AlertTriangle } from "lucide-react";
import { useToast } from "@/store/toast";

export function Toaster() {
  const toasts = useToast((s) => s.toasts);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const last = wrap.current?.lastElementChild;
    if (last) gsap.fromTo(last, { y: 24, opacity: 0, scale: 0.96 }, { y: 0, opacity: 1, scale: 1, duration: 0.5, ease: "back.out(1.6)" });
  }, [toasts.length]);

  return (
    <div ref={wrap} className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] flex flex-col gap-2 w-[min(92vw,22rem)]" aria-live="polite">
      {toasts.map((t) => {
        const Icon = t.tone === "red" ? AlertTriangle : t.tone === "green" ? CheckCircle2 : Info;
        const color = t.tone === "red" ? "text-red" : t.tone === "green" ? "text-green" : "text-blue";
        return (
          <div key={t.id} className="card flex items-start gap-3 px-4 py-3 shadow-lift">
            <Icon size={20} className={`${color} mt-0.5 shrink-0`} />
            <div className="min-w-0">
              <p className="text-sm font-semibold">{t.title}</p>
              {t.description && <p className="text-xs text-muted mt-0.5">{t.description}</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
