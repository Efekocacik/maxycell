"use client";
import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, Info, AlertTriangle } from "lucide-react";
import { useToast } from "@/store/toast";
import { duration, ease, spring } from "@/lib/motion";

export function Toaster() {
  const toasts = useToast((s) => s.toasts);
  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-[60] flex w-[min(92vw,22rem)] -translate-x-1/2 flex-col gap-2" role="status" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const Icon = t.tone === "red" ? AlertTriangle : t.tone === "green" ? CheckCircle2 : Info;
          const color = t.tone === "red" ? "text-red" : t.tone === "green" ? "text-green" : "text-blue-glow";
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1, transition: spring.pop }}
              exit={{ opacity: 0, y: 10, scale: 0.98, transition: { duration: duration.fast, ease: ease.in } }}
              className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-line bg-surface px-4 py-3 shadow-[0_20px_50px_-20px_rgba(12,16,24,0.3)]"
            >
              <Icon size={20} className={`${color} mt-0.5 shrink-0`} />
              <div className="min-w-0">
                <p className="text-sm font-semibold">{t.title}</p>
                {t.description && <p className="mt-0.5 text-xs text-muted">{t.description}</p>}
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
