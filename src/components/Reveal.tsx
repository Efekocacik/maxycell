"use client";
import { useRef, type ReactNode, type ElementType } from "react";
import { gsap } from "@/lib/gsap";
import { useGSAP } from "@gsap/react";

interface Props {
  children: ReactNode;
  as?: ElementType;
  className?: string;
  delay?: number;
  y?: number;
  /** Stagger direct children instead of animating the wrapper. */
  stagger?: number;
}

/** Scroll-triggered fade/slide-in. Wraps any block; use `stagger` for grids. */
export function Reveal({ children, as: Tag = "div", className = "", delay = 0, y = 28, stagger }: Props) {
  const ref = useRef<HTMLElement>(null);
  useGSAP(() => {
    const el = ref.current;
    if (!el) return;
    const targets = stagger ? Array.from(el.children) : el;
    gsap.fromTo(
      targets,
      { y, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.9,
        delay,
        stagger: stagger ?? 0,
        ease: "power3.out",
        scrollTrigger: { trigger: el, start: "top 88%", once: true },
      },
    );
  }, { scope: ref });
  const Comp = Tag as ElementType;
  return (
    <Comp ref={ref} className={className}>
      {children}
    </Comp>
  );
}
