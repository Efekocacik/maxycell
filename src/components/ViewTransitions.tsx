"use client";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useCart } from "@/store/cart";

type VTDocument = Document & { startViewTransition?: (cb: () => Promise<void> | void) => { finished: Promise<void> } };

/** Resolves the pending transition once the next route has rendered. */
let pending: (() => void) | null = null;

/**
 * Site-wide animated route changes with the native View Transitions API.
 *
 * Every same-origin link click is intercepted: the page cross-fades with a small lift, and when the link sits
 * inside a [data-vt-product] card its [data-vt-image] gets view-transition-name "product-image", so the photo
 * glides into the gallery on the product page (which carries the same name). Browsers without the API, reduced
 * motion, hidden tabs and modified clicks fall through to Next's normal navigation.
 *
 * We only preventDefault (no stopPropagation): Link's own onClick handlers (closing the drawer / menu) still run,
 * and Next skips its navigation because the event is already default-prevented.
 */
export function ViewTransitions() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!pending) return;
    const done = pending;
    pending = null;
    let finished = false;
    const finish = () => {
      if (!finished) {
        finished = true;
        done();
      }
    };
    requestAnimationFrame(() => requestAnimationFrame(finish));
    window.setTimeout(finish, 160);
  }, [pathname]);

  useEffect(() => {
    const doc = document as VTDocument;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      // Dev server compiles routes on first visit, which would freeze the page inside the transition.
      // Preview the real thing with `npm run preview` (production build).
      if (process.env.NODE_ENV !== "production") return;
      if (!doc.startViewTransition || document.visibilityState !== "visible") return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || !a.href) return;
      if ((a.target && a.target !== "_self") || a.hasAttribute("download") || a.dataset.noTransition !== undefined) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return; // hash jump on the same page

      e.preventDefault();

      // Name the clicked card's photo so it can morph into the gallery.
      const card = a.closest("[data-vt-product]");
      const img = card?.querySelector<HTMLElement>("[data-vt-image]") ?? null;
      if (img) {
        // A detail page already carries the name on its main photo: free it so names stay unique.
        document.querySelectorAll<HTMLElement>("[data-vt-main]").forEach((el) => (el.style.viewTransitionName = "none"));
        img.style.viewTransitionName = "product-image";
      }

      const dest = url.pathname + url.search + url.hash;
      const transition = doc.startViewTransition(
        () =>
          new Promise<void>((resolve) => {
            pending = resolve;
            useCart.getState().close();
            router.push(dest);
            window.setTimeout(() => {
              if (pending === resolve) {
                pending = null;
                resolve();
              }
            }, 1200);
          }),
      );
      transition.finished.finally(() => {
        if (img) img.style.viewTransitionName = "";
      });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [router]);

  return null;
}
