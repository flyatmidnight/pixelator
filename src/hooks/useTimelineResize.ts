import {
  useState,
  useRef,
  useCallback,
  useEffect,
  PointerEvent as ReactPointerEvent,
  RefObject,
} from "react";

export function useTimelineResize(
  onEnterCinema?: () => void,
  tracksCount: number = 2,
  rootRef?: RefObject<HTMLDivElement | null>,
) {
  const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
  // Deterministic overhead: padding (24px desktop / 20px mobile) + header (78px) + header margin (8px) + ruler (32px) + top track margin (8px) + bottom track margin (8px)
  const baseOverhead = isMobile ? 154 : 158;
  const trackHeight = 40;
  const trackGap = 8;

  const [overhead, setOverhead] = useState<number>(baseOverhead);
  const [customHeight, setCustomHeight] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragIntent, setDragIntent] = useState<
    "idle" | "expand" | "collapse" | "fullscreen-pending" | "fullscreen-ready"
  >("idle");
  const [elasticOffset, setElasticOffset] = useState<number>(0);
  const isFullscreenReadyRef = useRef(false);
  const dragStartY = useRef<number | null>(null);
  const startHeight = useRef<number>(0);
  const prevTracksRef = useRef(tracksCount);

  // When track count changes (tracks loaded or removed), immediately reset custom height
  // so the container height animates smoothly to the new stepped height in the same render
  if (prevTracksRef.current !== tracksCount) {
    prevTracksRef.current = tracksCount;
    if (customHeight !== null) {
      setCustomHeight(null);
    }
  }

  // Refine overhead if DOM styles differ from standard, and adapt on window resize
  useEffect(() => {
    const root = rootRef?.current;
    if (!root) return;

    const updateMetrics = () => {
      const isMob = window.innerWidth < 640;
      const style = window.getComputedStyle(root);
      const padTop = parseFloat(style.paddingTop) || (isMob ? 20 : 24);
      const padBottom = parseFloat(style.paddingBottom) || 0;

      const headerEl = root.querySelector<HTMLElement>(
        "[data-timeline-header]",
      );
      const rulerEl = root.querySelector<HTMLElement>("[data-timeline-ruler]");

      let headerH = isMob ? 80 : 78;
      let headerMb = 8;
      if (headerEl) {
        headerH = headerEl.getBoundingClientRect().height;
        const headerStyle = window.getComputedStyle(headerEl);
        headerMb = parseFloat(headerStyle.marginBottom) || 8;
      }

      const rulerH = rulerEl?.getBoundingClientRect().height || 32;
      // 8px mt above tracks + 8px pb below tracks
      const computed = Math.round(
        padTop + padBottom + headerH + headerMb + rulerH + 8 + 8,
      );

      setOverhead((prev) => (Math.abs(prev - computed) > 2 ? computed : prev));
    };

    updateMetrics();
    window.addEventListener("resize", updateMetrics);
    return () => window.removeEventListener("resize", updateMetrics);
  }, [rootRef]);

  // Stepped series logic:
  // - 1 track: shows 1 full track (40px) with balanced 8px top/bottom margin
  // - 2 tracks: shows 2 full tracks (80px) + 8px gap + 8px top/bottom margin
  // - > 2 tracks: shows EXACTLY 2 and 1/2 tracks (2 full tracks + 2 gaps + 20px of 3rd track)
  let minHeight: number;
  if (tracksCount <= 1) {
    minHeight = Math.round(overhead + 1 * trackHeight);
  } else if (tracksCount === 2) {
    minHeight = Math.round(overhead + 2 * trackHeight + 1 * trackGap);
  } else {
    minHeight = Math.round(
      overhead + 2 * trackHeight + 2 * trackGap + Math.round(0.5 * trackHeight),
    );
  }

  const defaultHeight = minHeight;
  const maxContentHeight = Math.round(
    overhead +
      Math.max(tracksCount, 2) * trackHeight +
      (Math.max(tracksCount, 2) - 1) * trackGap,
  );
  const screenLimit =
    typeof window !== "undefined" ? window.innerHeight * 0.65 : 550;
  const maxHeight = Math.min(screenLimit, maxContentHeight);

  // Clamp customHeight directly in render without needing an extra useEffect
  const effectiveHeight =
    customHeight !== null
      ? Math.max(minHeight, Math.min(maxHeight, customHeight))
      : defaultHeight;

  const handleResizeStart = useCallback(
    (e: ReactPointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;

      e.preventDefault();
      e.stopPropagation();

      dragStartY.current = e.clientY;
      startHeight.current = effectiveHeight;
      setIsDragging(true);

      const onMove = (e2: PointerEvent) => {
        if (e2.pointerType === "mouse" && e2.buttons === 0) {
          onEnd();
          return;
        }

        if (dragStartY.current === null) return;
        const dy = dragStartY.current - e2.clientY;

        const isAtMin = startHeight.current <= minHeight + 10;

        if (isAtMin && dy <= 0) {
          // Pulling down at minimum height -> rubber-band pull for fullscreen
          const pullDist = Math.max(0, -dy);
          const rubberBandOffset = Math.round(Math.min(20, pullDist * 0.45));
          setElasticOffset(rubberBandOffset);

          const isReady = pullDist >= 24;
          isFullscreenReadyRef.current = isReady;

          if (isReady) {
            setDragIntent("fullscreen-ready");
          } else if (pullDist > 4) {
            setDragIntent("fullscreen-pending");
          } else {
            setDragIntent("idle");
          }
          return;
        }

        // Normal resize (expanding up, or shrinking down from expanded height)
        setElasticOffset(0);
        isFullscreenReadyRef.current = false;

        if (dy > 5) {
          setDragIntent("expand");
        } else if (dy < -5) {
          setDragIntent("collapse");
        } else {
          setDragIntent("idle");
        }

        const rawNewHeight = startHeight.current + dy;
        const targetHeight = Math.max(
          minHeight,
          Math.min(maxHeight, rawNewHeight),
        );
        setCustomHeight(targetHeight);
      };

      const onEnd = () => {
        const wasReady = isFullscreenReadyRef.current;
        dragStartY.current = null;
        setIsDragging(false);
        setDragIntent("idle");
        setElasticOffset(0);
        isFullscreenReadyRef.current = false;

        document.removeEventListener("pointermove", onMove);
        document.removeEventListener("pointerup", onEnd);
        document.removeEventListener("pointercancel", onEnd);

        if (wasReady && onEnterCinema) {
          onEnterCinema();
          return;
        }

        setCustomHeight((prev) => {
          if (prev !== null && prev <= minHeight + 2) {
            return null;
          }
          return prev;
        });
      };

      document.addEventListener("pointermove", onMove);
      document.addEventListener("pointerup", onEnd);
      document.addEventListener("pointercancel", onEnd);
    },
    [effectiveHeight, onEnterCinema, minHeight, maxHeight],
  );

  return {
    effectiveHeight,
    customHeight,
    isDragging,
    dragIntent,
    elasticOffset,
    handleResizeStart,
    minHeight,
    maxHeight,
  };
}
