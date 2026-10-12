/**
 * Shared motion tokens. One easing family and a small duration scale keep every
 * transition on the site feeling related (ui-ux-pro-max: "motion tokens, not one
 * duration for everything"; exits are faster than entrances).
 */
export const ease = {
  /** Decelerates into place; default for entrances. */
  out: [0.16, 1, 0.3, 1] as const,
  /** Accelerates away; for exits. */
  in: [0.4, 0, 1, 1] as const,
  /** Symmetric; for small state changes. */
  inOut: [0.65, 0, 0.35, 1] as const,
};

export const duration = {
  /** Press / hover feedback. */
  micro: 0.15,
  /** Small state changes (badges, toggles). */
  fast: 0.25,
  /** Entrances and layout shifts. */
  base: 0.45,
  /** Large panels and hero reveals. */
  slow: 0.8,
};

export const spring = {
  /** Drawers and sheets: quick, settled, no wobble. */
  sheet: { type: "spring" as const, stiffness: 380, damping: 38, mass: 0.9 },
  /** Small elements that should feel tactile. */
  pop: { type: "spring" as const, stiffness: 520, damping: 26, mass: 0.7 },
};

export const fadeUp = (delay = 0, y = 16) => ({
  initial: { opacity: 0, y },
  animate: { opacity: 1, y: 0 },
  transition: { duration: duration.base, delay, ease: ease.out },
});

export const inViewFadeUp = (delay = 0, y = 20) => ({
  initial: { opacity: 0, y },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-8% 0px" },
  transition: { duration: duration.slow, delay, ease: ease.out },
});
