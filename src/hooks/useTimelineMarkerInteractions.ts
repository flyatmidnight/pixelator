import {
  useRef,
  useCallback,
  useEffect,
  PointerEvent as ReactPointerEvent,
} from "react";
import type { Marker } from "@/utils/types";
import { generateId } from "@/utils/libs";

interface UseTimelineMarkerInteractionsProps {
  markers: Marker[];
  setMarkers: (val: Marker[] | ((prev: Marker[]) => Marker[])) => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
  cachedContainerRectRef: React.MutableRefObject<DOMRect | null>;
  seekVideo: (time: number, isDrag?: boolean) => void;
  lastScrubTimeRef: React.MutableRefObject<number | undefined>;
}

export function useTimelineMarkerInteractions({
  markers,
  setMarkers,
  containerRef,
  cachedContainerRectRef,
  seekVideo,
  lastScrubTimeRef,
}: UseTimelineMarkerInteractionsProps) {
  const markersRef = useRef(markers);
  markersRef.current = markers;

  const draggingMarkerIdRef = useRef<string | null>(null);
  const lastRulerTapRef = useRef<number>(0);

  const startMarkerDrag = useCallback(
    (e: ReactPointerEvent, id: string) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.stopPropagation();
      if (containerRef.current) {
        cachedContainerRectRef.current =
          containerRef.current.getBoundingClientRect();
      }
      draggingMarkerIdRef.current = id;
    },
    [containerRef, cachedContainerRectRef],
  );

  const handleMarkerMouseMove = useCallback(
    (timeAtCursor: number) => {
      if (!draggingMarkerIdRef.current) return false;
      const markerId = draggingMarkerIdRef.current;
      setMarkers((prev) =>
        prev.map((m) => (m.id === markerId ? { ...m, time: timeAtCursor } : m)),
      );
      lastScrubTimeRef.current = timeAtCursor;
      seekVideo(timeAtCursor);
      return true;
    },
    [setMarkers, lastScrubTimeRef, seekVideo],
  );

  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    };
  }, []);

  const startMarkerLongPress = useCallback(
    (startX: number, startY: number) => {
      let isCancelled = false;

      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = setTimeout(() => {
        if (!isCancelled && markersRef.current.length > 0) {
          if (window.confirm("Clear all markers?")) {
            setMarkers([]);
          }
        }
      }, 600);

      const onPointerMove = (moveEvent: PointerEvent) => {
        if (
          Math.abs(moveEvent.clientX - startX) > 12 ||
          Math.abs(moveEvent.clientY - startY) > 12
        ) {
          isCancelled = true;
          if (longPressTimerRef.current) {
            clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = null;
          }
          window.removeEventListener("pointermove", onPointerMove);
        }
      };

      const cleanup = () => {
        isCancelled = true;
        if (longPressTimerRef.current) {
          clearTimeout(longPressTimerRef.current);
          longPressTimerRef.current = null;
        }
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", cleanup);
        window.removeEventListener("pointercancel", cleanup);
      };

      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", cleanup);
      window.addEventListener("pointercancel", cleanup);
    },
    [setMarkers],
  );

  const handleRulerDoubleTap = useCallback(
    (time: number) => {
      const now = Date.now();
      if (now - lastRulerTapRef.current < 400) {
        setMarkers((prev) => [...prev, { id: generateId(), time }]);
        lastRulerTapRef.current = 0;
      } else {
        lastRulerTapRef.current = now;
      }
    },
    [setMarkers],
  );

  const resetMarkerDrag = useCallback(() => {
    draggingMarkerIdRef.current = null;
  }, []);

  return {
    markersRef,
    draggingMarkerIdRef,
    startMarkerDrag,
    handleMarkerMouseMove,
    startMarkerLongPress,
    handleRulerDoubleTap,
    resetMarkerDrag,
  };
}
