"use client";
import Image from "next/image";
import { useCallback, useEffect, useRef } from "react";
import { useAnimate, useReducedMotion, type AnimationPlaybackControlsWithThen, type AnimationSequence } from "motion/react";
import { INTRO_DONE_EVENT, INTRO_KEY } from "@/lib/intro";
import { ease } from "@/lib/motion";

/** Seven packs, one per family colour in turn: lithium blue, alkaline red, special green. */
const TILES = [
  { slug: "cr2032", tint: "#e7efff" },
  { slug: "ag13", tint: "#ffe9e6" },
  { slug: "23a", tint: "#e1f5ea" },
  { slug: "cr2450", tint: "#e7efff" },
  { slug: "ag10", tint: "#ffe9e6" },
  { slug: "27a", tint: "#e1f5ea" },
  { slug: "cr2025", tint: "#e7efff" },
];

/**
 * Opening animation (home page, once per session): the packs rise, stack, spread into a column and clear
 * away while two short lines turn in. Built with Motion (already on the page) instead of a second animation
 * library; every step is a transform or opacity change, so it stays on the compositor.
 *
 * The overlay is hidden by CSS unless the boot script in <head> marked the page with data-intro, so repeat
 * visitors pay nothing. The page underneath is fully rendered the whole time and is uncovered as the overlay
 * fades. "Geç" or Escape skips it.
 */
export function IntroLoader() {
  const [scope, animateIn] = useAnimate();
  const reduced = useReducedMotion();
  const controls = useRef<AnimationPlaybackControlsWithThen | null>(null);
  const finished = useRef(false);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    try {
      sessionStorage.setItem(INTRO_KEY, "1");
    } catch {
      /* private mode: the intro may replay on the next visit, nothing breaks */
    }
    document.documentElement.removeAttribute("data-intro");
    window.dispatchEvent(new Event(INTRO_DONE_EVENT));
  }, []);

  const skip = useCallback(() => {
    const root = scope.current as HTMLElement | null;
    controls.current?.stop();
    if (!root) return finish();
    animateIn(root, { opacity: 0 }, { duration: 0.22 }).then(finish);
  }, [animateIn, finish, scope]);

  useEffect(() => {
    const html = document.documentElement;
    const root = scope.current as HTMLElement | null;
    if (!root || !html.hasAttribute("data-intro")) return;
    if (reduced) {
      finish();
      return;
    }
    const all = (sel: string) => Array.from(root.querySelectorAll<HTMLElement>(sel));
    const stage = root.querySelector<HTMLElement>("[data-stage]");
    const caption = root.querySelector<HTMLElement>("[data-caption]");
    const tiles = all("[data-tile]");
    const words = all("[data-word]");
    if (!stage || !caption) return finish();
    const n = tiles.length;

    const seq: AnimationSequence = [
      [stage, { opacity: [0, 1], y: ["55vh", "0vh"] }, { duration: 0.6, ease: ease.out, at: 0 }],
      ...tiles.map((t, i): AnimationSequence[number] => [t, { opacity: [0, 1] }, { duration: 0.35, at: 0.12 + i * 0.04 }]),
      ...words.map((w, k): AnimationSequence[number] => [w, { opacity: [0, 1], rotateX: [75, 0] }, { duration: 0.5, ease: ease.out, at: 0.3 + k * 0.07 }]),
      [caption, { opacity: [0, 0.75], y: [8, 0] }, { duration: 0.5, at: 0.45 }],
      // stack: later packs grow and climb
      ...tiles.map((t, i): AnimationSequence[number] => [t, { scale: 1 + i * 0.11, y: `${-i * 16}%` }, { duration: 0.65, ease: ease.inOut, at: 0.75 + (n - 1 - i) * 0.02 }]),
      // spread: an even column
      ...tiles.map((t, i): AnimationSequence[number] => [t, { scale: 1, y: `${(i - (n - 1) / 2) * 105}%` }, { duration: 0.7, ease: ease.inOut, at: 1.5 + (n - 1 - i) * 0.02 }]),
      ...words.map((w, k): AnimationSequence[number] => [w, { opacity: 0, rotateX: -70 }, { duration: 0.35, ease: ease.in, at: 2.0 + k * 0.04 }]),
      [caption, { opacity: 0 }, { duration: 0.3, at: 1.95 }],
      ...tiles.map((t, i): AnimationSequence[number] => [t, { opacity: 0 }, { duration: 0.3, at: 2.05 + (n - 1 - i) * 0.03 }]),
      [root, { opacity: 0 }, { duration: 0.4, at: 2.35 }],
    ];
    const run = animateIn(seq);
    controls.current = run;
    run.then(finish);

    const onKey = (e: KeyboardEvent) => e.key === "Escape" && skip();
    window.addEventListener("keydown", onKey);
    return () => {
      run.stop();
      window.removeEventListener("keydown", onKey);
    };
  }, [animateIn, finish, reduced, scope, skip]);

  return (
    <div ref={scope} className="mxi-root" data-testid="intro" role="presentation">
      <div data-stage className="mxi-stage" aria-hidden="true">
        <p className="mxi-word mxi-word-l">
          <span data-word>Küçük</span>
          <span data-word>hücre</span>
        </p>
        <div className="mxi-stack">
          {TILES.map((t) => (
            <div key={t.slug} data-tile className="mxi-tile" style={{ background: t.tint }}>
              <Image src={`/products/${t.slug}/front-cut-md.webp`} alt="" fill sizes="(min-width: 1025px) 8vw, 24vw" className="object-contain p-[12%]" />
            </div>
          ))}
        </div>
        <p className="mxi-word mxi-word-r">
          <span data-word>Büyük</span>
          <span data-word>güç</span>
        </p>
      </div>
      <p data-caption className="mxi-caption" aria-hidden="true">
        Maxycell · New York
      </p>
      <button type="button" onClick={skip} className="mxi-skip">
        Geç
      </button>
    </div>
  );
}
