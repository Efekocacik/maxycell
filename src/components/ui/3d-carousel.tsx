"use client";

// 3D photo carousel: faces arranged on a cylinder you drag to spin. Adapted from
// the crafter-style component to be data-driven (items instead of picsum
// keywords), externally controllable (`activeId` spins a face to the front) and
// to use the `motion` package (`motion/react`), which is framer-motion's
// current name. Clicking a face opens an overlay rendered by `renderDetail`.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useAnimation, useMotionValue, useTransform } from "motion/react";

type AnimationControls = ReturnType<typeof useAnimation>;

import { cn } from "@/lib/utils";

export const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

type UseMediaQueryOptions = {
  defaultValue?: boolean;
  initializeWithValue?: boolean;
};

const IS_SERVER = typeof window === "undefined";

export function useMediaQuery(query: string, { defaultValue = false, initializeWithValue = true }: UseMediaQueryOptions = {}): boolean {
  const getMatches = (q: string): boolean => {
    if (IS_SERVER) return defaultValue;
    return window.matchMedia(q).matches;
  };

  const [matches, setMatches] = useState<boolean>(() => (initializeWithValue ? getMatches(query) : defaultValue));

  useIsomorphicLayoutEffect(() => {
    const matchMedia = window.matchMedia(query);
    const handleChange = () => setMatches(matchMedia.matches);
    handleChange();
    matchMedia.addEventListener("change", handleChange);
    return () => matchMedia.removeEventListener("change", handleChange);
  }, [query]);

  return matches;
}

export interface CarouselItem {
  id: string;
  image: string;
  title: string;
  subtitle?: string;
}

const duration = 0.15;
const transition = { duration, ease: [0.32, 0.72, 0, 1] as const };
const transitionOverlay = { duration: 0.5, ease: [0.32, 0.72, 0, 1] as const };

const Carousel = memo(
  ({
    handleClick,
    controls,
    cards,
    isCarouselActive,
    rotation,
    activeIndex,
  }: {
    handleClick: (item: CarouselItem, index: number) => void;
    controls: AnimationControls;
    cards: CarouselItem[];
    isCarouselActive: boolean;
    rotation: ReturnType<typeof useMotionValue<number>>;
    activeIndex: number;
  }) => {
    const isScreenSizeSm = useMediaQuery("(max-width: 640px)");
    const faceCount = Math.max(cards.length, 1);
    // Faces keep a readable size however many there are: the cylinder grows with the
    // count and the camera backs off with the radius so the front face lands at ~1.4×.
    const targetFace = isScreenSizeSm ? 150 : 220;
    const cylinderWidth = Math.max(isScreenSizeSm ? 1100 : 1800, faceCount * targetFace);
    const faceWidth = cylinderWidth / faceCount;
    const radius = cylinderWidth / (2 * Math.PI);
    const perspective = Math.max(1000, radius * 3.5);
    const transform = useTransform(rotation, (value) => `rotate3d(0, 1, 0, ${value}deg)`);

    return (
      <div
        className="flex h-full items-center justify-center"
        style={{ perspective: `${perspective}px`, transformStyle: "preserve-3d", willChange: "transform" }}
      >
        <motion.div
          drag={isCarouselActive ? "x" : false}
          className="relative flex h-full origin-center cursor-grab justify-center active:cursor-grabbing"
          style={{ transform, rotateY: rotation, width: cylinderWidth, transformStyle: "preserve-3d" }}
          onDrag={(_, info) => isCarouselActive && rotation.set(rotation.get() + info.offset.x * 0.05)}
          onDragEnd={(_, info) =>
            isCarouselActive &&
            controls.start({
              rotateY: rotation.get() + info.velocity.x * 0.05,
              transition: { type: "spring", stiffness: 100, damping: 30, mass: 0.1 },
            })
          }
          animate={controls}
        >
          {cards.map((item, i) => (
            <motion.div
              key={`key-${item.id}-${i}`}
              className="absolute flex h-full origin-center items-center justify-center rounded-xl p-2"
              style={{ width: `${faceWidth}px`, transform: `rotateY(${i * (360 / faceCount)}deg) translateZ(${radius}px)` }}
              onClick={() => handleClick(item, i)}
              role="button"
              tabIndex={0}
              aria-label={`${item.title} – ayrıntıları aç`}
              aria-current={i === activeIndex ? "true" : undefined}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleClick(item, i);
                }
              }}
            >
              <motion.img
                src={item.image}
                alt={item.title}
                layoutId={`img-${item.id}`}
                draggable={false}
                className={cn(
                  "pointer-events-none aspect-square w-full rounded-xl object-cover ring-1 ring-white/10 transition-shadow",
                  i === activeIndex && "shadow-[0_0_0_2px_rgba(240,220,174,0.9),0_30px_60px_-20px_rgba(21,103,230,0.6)]",
                )}
                initial={{ filter: "blur(4px)" }}
                layout="position"
                animate={{ filter: "blur(0px)" }}
                transition={transition}
              />
            </motion.div>
          ))}
        </motion.div>
      </div>
    );
  },
);
Carousel.displayName = "Carousel";

export interface ThreeDPhotoCarouselProps {
  items: CarouselItem[];
  /** Spins this item to the front when it changes (e.g. picked from a selector above). */
  activeId?: string;
  onActiveChange?: (item: CarouselItem) => void;
  /** Overlay content for a clicked face; defaults to the enlarged image. */
  renderDetail?: (item: CarouselItem, close: () => void) => ReactNode;
  className?: string;
  /** Stage height, any CSS length. @default "500px" */
  height?: string;
}

function ThreeDPhotoCarousel({ items, activeId, onActiveChange, renderDetail, className, height = "500px" }: ThreeDPhotoCarouselProps) {
  const [active, setActive] = useState<CarouselItem | null>(null);
  const [isCarouselActive, setIsCarouselActive] = useState(true);
  const controls = useAnimation();
  const rotation = useMotionValue(0);
  const cards = useMemo(() => items, [items]);
  const faceCount = Math.max(cards.length, 1);
  const activeIndex = Math.max(0, cards.findIndex((c) => c.id === activeId));
  const lastSpun = useRef<string | undefined>(undefined);

  // Bring the selected face to the front, taking the short way round.
  useEffect(() => {
    if (!activeId || activeId === lastSpun.current) return;
    lastSpun.current = activeId;
    const i = cards.findIndex((c) => c.id === activeId);
    if (i < 0) return;
    const step = 360 / faceCount;
    const current = rotation.get();
    const target = -i * step;
    const delta = ((((target - current) % 360) + 540) % 360) - 180;
    controls.start({ rotateY: current + delta, transition: { type: "spring", stiffness: 90, damping: 22, mass: 0.4 } });
  }, [activeId, cards, controls, faceCount, rotation]);

  // Report the face nearest the front as the user drags.
  useEffect(() => {
    if (!onActiveChange) return;
    return rotation.on("change", (v) => {
      const step = 360 / faceCount;
      const idx = ((Math.round(-v / step) % faceCount) + faceCount) % faceCount;
      const item = cards[idx];
      if (item && item.id !== lastSpun.current) {
        lastSpun.current = item.id;
        onActiveChange(item);
      }
    });
  }, [rotation, faceCount, cards, onActiveChange]);

  const handleClick = (item: CarouselItem) => {
    setActive(item);
    setIsCarouselActive(false);
    controls.stop();
  };

  const handleClose = () => {
    setActive(null);
    setIsCarouselActive(true);
  };

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && handleClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);

  return (
    <motion.div layout className={cn("relative", className)}>
      <AnimatePresence mode="sync">
        {active && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            layoutId={`img-container-${active.id}`}
            layout="position"
            onClick={handleClose}
            className="fixed inset-0 z-50 flex items-center justify-center bg-night/70 p-4 backdrop-blur-sm sm:p-10"
            style={{ willChange: "opacity" }}
            transition={transitionOverlay}
            role="dialog"
            aria-modal="true"
            aria-label={active.title}
          >
            <div onClick={(e) => e.stopPropagation()} className="max-h-full w-full max-w-4xl overflow-y-auto">
              {renderDetail ? (
                renderDetail(active, handleClose)
              ) : (
                <motion.img
                  layoutId={`img-${active.id}`}
                  src={active.image}
                  alt={active.title}
                  className="mx-auto max-h-[80vh] max-w-full rounded-lg shadow-lg"
                  initial={{ scale: 0.5 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: 0.5, duration: 0.5, ease: [0.25, 0.1, 0.25, 1] }}
                  style={{ willChange: "transform" }}
                />
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="relative w-full overflow-hidden" style={{ height }}>
        <Carousel handleClick={handleClick} controls={controls} cards={cards} isCarouselActive={isCarouselActive} rotation={rotation} activeIndex={activeIndex} />
      </div>
    </motion.div>
  );
}

export { ThreeDPhotoCarousel };
