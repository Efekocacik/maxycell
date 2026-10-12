"use client";
import { useEffect } from "react";
import { motion } from "motion/react";
import { duration, ease } from "@/lib/motion";

/** Route transition: a short fade-up on client navigations. The first load renders as-is (no hidden SSR content). */
let navigated = false;

export default function Template({ children }: { children: React.ReactNode }) {
  const first = !navigated;
  useEffect(() => {
    navigated = true;
  }, []);
  return (
    <motion.div initial={first ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: duration.base, ease: ease.out }}>
      {children}
    </motion.div>
  );
}
