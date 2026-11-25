import { useRef, useCallback, PointerEvent as ReactPointerEvent } from "react";
import type { Marker } from "@/utils/types";

export interface UseTimelineMarkerInteractionsProps {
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

  const startMarkerLongPress = useCallback(
    (startX: number, startY: number) => {
      let isCancelled = false;

      const timer = setTimeout(() => {
        if (!isCancelled && markersRef.current.length > 0) {
          setMarkers([]);
        }
      }, 1000);

      const onPointerMove = (moveEvent: PointerEvent) => {
        if (
          Math.abs(moveEvent.clientX - startX) > 5 ||
          Math.abs(moveEvent.clientY - startY) > 5
        ) {
          isCancelled = true;
          clearTimeout(timer);
          window.removeEventListener("pointermove", onPointerMove);
        }
      };

      const cleanup = () => {
        clearTimeout(timer);
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", cleanup);
      };

      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", cleanup);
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
    resetMarkerDrag,
  };
}
