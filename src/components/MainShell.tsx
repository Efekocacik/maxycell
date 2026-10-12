"use client";
import { usePathname } from "next/navigation";

/** The header is fixed; inner pages reserve its height, the home page lets its first scene run under it. */
export function MainShell({ children }: { children: React.ReactNode }) {
  const home = usePathname() === "/";
  return (
    <main id="main" className={`flex-1 ${home ? "" : "pt-16 sm:pt-[72px]"}`}>
      {children}
    </main>
  );
}
