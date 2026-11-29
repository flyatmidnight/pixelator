import {
  useState,
  useRef,
  useCallback,
  useEffect,
  PointerEvent as ReactPointerEvent,
  RefObject,
} from "react";
import type {
  TimelineDragIntent,
  UseTimelineResizeResult,
} from "@/utils/types";
import { setDragCursor } from "@/utils/timeline";

export function useTimelineResize(
  onEnterFullscreen?: () => void,
  tracksCount: number = 2,
  rootRef?: RefObject<HTMLDivElement | null>,
): UseTimelineResizeResult {
  const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
  const baseOverhead = isMobile ? 150 : 162;
  const trackHeight = isMobile ? 32 : 40;
  const trackGap = isMobile ? 6 : 8;

  const [overhead, setOverhead] = useState<number>(baseOverhead);
  const [customHeight, setCustomHeight] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragIntent, setDragIntent] = useState<TimelineDragIntent>("idle");
  const [elasticOffset, setElasticOffset] = useState<number>(0);
  const isFullscreenReadyRef = useRef(false);
  const dragStartY = useRef<number | null>(null);
  const startHeight = useRef<number>(0);

  useEffect(() => {
    const root = rootRef?.current;
    if (!root) return;

    const updateMetrics = () => {
      const isMob = window.innerWidth < 640;
      const style = window.getComputedStyle(root);
      const padTop = parseFloat(style.paddingTop) || (isMob ? 20 : 24);
      const padBottom = parseFloat(style.paddingBottom) || (isMob ? 14 : 12);

      const headerEl = root.querySelector<HTMLElement>(
        "[data-timeline-header]",
      );
      const rulerEl = root.querySelector<HTMLElement>("[data-timeline-ruler]");

      let headerH = isMob ? 80 : 78;
      let headerMb = 8;
      if (headerEl) {
        headerH = headerEl.getBoundingClientRect().height;
        if (headerH <= 0) return;
        const headerStyle = window.getComputedStyle(headerEl);
        headerMb = parseFloat(headerStyle.marginBottom) || 8;
      }

      const rulerH = rulerEl?.getBoundingClientRect().height || 32;
      const computed = Math.round(
        padTop + padBottom + headerH + headerMb + rulerH + 8 + 8,
      );

      setOverhead((prev) => (Math.abs(prev - computed) > 2 ? computed : prev));
    };

    updateMetrics();
    window.addEventListener("resize", updateMetrics);
    return () => window.removeEventListener("resize", updateMetrics);
  }, [rootRef]);

  const trackPeek = 2;
  const compactTrackRowsHeight = 1 * trackHeight + 1 * trackGap + trackPeek;
  const minHeight = Math.round(overhead + compactTrackRowsHeight);
  const defaultHeight = minHeight;

  const allRowsContentHeight = Math.round(
    overhead +
      tracksCount * trackHeight +
      Math.max(0, tracksCount - 1) * trackGap +
      24,
  );

  const maxAvailableOnScreen =
    typeof window !== "undefined"
      ? Math.max(defaultHeight, window.innerHeight - 180)
      : 550;
  const screenLimit = maxAvailableOnScreen;

  const maxAllowedHeight = Math.round(
    Math.min(screenLimit, Math.max(defaultHeight, allRowsContentHeight)),
  );
  const maxHeight = maxAllowedHeight;

  const effectiveHeight =
    customHeight !== null
      ? Math.max(minHeight, Math.min(maxHeight, customHeight))
      : defaultHeight;

  const startedAtMinRef = useRef(false);

  const handleResizeStart = useCallback(
    (e: ReactPointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;

      e.preventDefault();
      e.stopPropagation();

      dragStartY.current = e.clientY;
      startHeight.current = effectiveHeight;
      startedAtMinRef.current = effectiveHeight <= minHeight + 2;
      setIsDragging(true);
      setDragCursor("ns-resize");

      const onMove = (e2: PointerEvent) => {
        if (e2.pointerType === "mouse" && e2.buttons === 0) {
          onEnd();
          return;
        }

        if (dragStartY.current === null) return;
        const dy = dragStartY.current - e2.clientY;

        // If the gesture STARTED when already at minHeight, pulling down triggers elastic pull for fullscreen
        if (startedAtMinRef.current && dy <= 0) {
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

        // For normal dragging (started above minHeight, or pulling up from minHeight):
        setElasticOffset(0);
        isFullscreenReadyRef.current = false;

        const rawNewHeight = startHeight.current + dy;

        // Pulling down to collapse: stops strictly at minHeight;
        // User must release pointer before initiating the elastic fullscreen pull
        if (dy < -5) {
          if (rawNewHeight <= minHeight) {
            setCustomHeight(minHeight);
            setDragIntent("idle");
          } else {
            setCustomHeight(rawNewHeight);
            setDragIntent("collapse");
          }
          return;
        }

        // Pulling up to expand:
        if (dy > 5) {
          // If all rows are already shown before reaching maximum height or comes to maximum height, no need to show expand
          const canExpand = startHeight.current < maxAllowedHeight - 2;
          if (!canExpand || rawNewHeight >= maxAllowedHeight - 2) {
            setCustomHeight(maxAllowedHeight);
            setDragIntent("idle");
          } else {
            setCustomHeight(rawNewHeight);
            setDragIntent("expand");
          }
          return;
        }

        setDragIntent("idle");
      };

      const onEnd = () => {
        setDragCursor();
        const wasReady = isFullscreenReadyRef.current;
        dragStartY.current = null;
        setIsDragging(false);
        setDragIntent("idle");
        setElasticOffset(0);
        isFullscreenReadyRef.current = false;
        startedAtMinRef.current = false;

        document.removeEventListener("pointermove", onMove);
        document.removeEventListener("pointerup", onEnd);
        document.removeEventListener("pointercancel", onEnd);

        if (wasReady && onEnterFullscreen) {
          onEnterFullscreen();
          return;
        }

        setCustomHeight((prev) => {
          if (prev !== null && Math.abs(prev - defaultHeight) <= 3) {
            return null;
          }
          return prev;
        });
      };

      document.addEventListener("pointermove", onMove);
      document.addEventListener("pointerup", onEnd);
      document.addEventListener("pointercancel", onEnd);
    },
    [
      effectiveHeight,
      onEnterFullscreen,
      minHeight,
      defaultHeight,
      maxAllowedHeight,
    ],
  );

  return {
    effectiveHeight,
    customHeight,
    isDragging,
    dragIntent,
    elasticOffset,
    handleResizeStart,
    minHeight,
    defaultHeight,
    maxHeight,
  };
}
