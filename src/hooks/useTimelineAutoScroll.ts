import { useEffect, RefObject } from "react";

export interface UseTimelineAutoScrollProps {
  scrollContainerRef?: RefObject<HTMLDivElement | null>;
  isDragging: () => boolean;
  onScroll?: () => void;
  onAutoScrollStep?: (scrollDelta: number) => void;
  getMouseX: () => number;
}

export function useTimelineAutoScroll({
  scrollContainerRef,
  isDragging,
  onScroll,
  onAutoScrollStep,
  getMouseX,
}: UseTimelineAutoScrollProps) {
  useEffect(() => {
    let autoScrollRaf: number | null = null;
    const scrollContainer = scrollContainerRef?.current;

    const handleScroll = () => {
      onScroll?.();
    };

    scrollContainer?.addEventListener("scroll", handleScroll, {
      passive: true,
    });

    const autoScrollLoop = () => {
      if (isDragging() && scrollContainerRef?.current) {
        const sc = scrollContainerRef.current;
        const maxScroll = sc.scrollWidth - sc.clientWidth;

        if (maxScroll > 1) {
          const rect = sc.getBoundingClientRect();
          const edgeThreshold = 55;
          const maxScrollSpeed = 16;
          let scrollDelta = 0;
          const currentMouseX = getMouseX();

          if (currentMouseX < rect.left + edgeThreshold && sc.scrollLeft > 0) {
            const rawRatio = Math.max(
              0,
              Math.min(1, 1 - (currentMouseX - rect.left) / edgeThreshold),
            );
            const curvedRatio = Math.pow(rawRatio, 1.7);
            scrollDelta = -Math.max(0.5, maxScrollSpeed * curvedRatio);
          } else if (
            currentMouseX > rect.right - edgeThreshold &&
            sc.scrollLeft < maxScroll
          ) {
            const rawRatio = Math.max(
              0,
              Math.min(1, 1 - (rect.right - currentMouseX) / edgeThreshold),
            );
            const curvedRatio = Math.pow(rawRatio, 1.7);
            scrollDelta = Math.max(0.5, maxScrollSpeed * curvedRatio);
          }

          if (scrollDelta !== 0) {
            const prevScrollLeft = sc.scrollLeft;
            sc.scrollLeft = Math.max(
              0,
              Math.min(sc.scrollLeft + scrollDelta, maxScroll),
            );
            const actualDelta = sc.scrollLeft - prevScrollLeft;
            if (actualDelta !== 0) {
              onAutoScrollStep?.(actualDelta);
            }
          }
        }
      }
      autoScrollRaf = requestAnimationFrame(autoScrollLoop);
    };

    autoScrollRaf = requestAnimationFrame(autoScrollLoop);

    return () => {
      if (autoScrollRaf) cancelAnimationFrame(autoScrollRaf);
      scrollContainer?.removeEventListener("scroll", handleScroll);
    };
  }, [scrollContainerRef, isDragging, onScroll, onAutoScrollStep, getMouseX]);
}
