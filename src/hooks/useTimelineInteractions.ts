import { useEffect, useRef, useState, useCallback } from "react";
import { Mask, Cut, Marker } from "@/types";
interface UseTimelineInteractionsProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  playerRef: React.RefObject<HTMLVideoElement | HTMLImageElement | null>;
  duration: number;
  markers: Marker[];
  setMarkers: React.Dispatch<React.SetStateAction<Marker[]>>;
  masks: Mask[];
  setMasks: React.Dispatch<React.SetStateAction<Mask[]>>;
  cuts: Cut[];
  setCuts: React.Dispatch<React.SetStateAction<Cut[]>>;
  lastScrubTimeRef: React.MutableRefObject<number | undefined>;
}

export function useTimelineInteractions({
  containerRef,
  playerRef,
  duration,
  markers,
  setMarkers,
  setMasks,
  setCuts,
  lastScrubTimeRef,
}: UseTimelineInteractionsProps) {
  const isScrubbingRef = useRef(false);
  const draggingIdRef = useRef<string | null>(null);
  const [draggingMaskId, setDraggingMaskId] = useState<string | null>(null);
  const draggingTypeRef = useRef<"start" | "end" | "both" | null>(null);
  const dragStartOffsetRef = useRef<number>(0);
  const lastVideoSeekRef = useRef<number>(0);

  // Dragging logic for cuts
  const draggingCutIdRef = useRef<string | null>(null);
  const draggingCutTypeRef = useRef<"start" | "end" | "both" | "create" | null>(
    null,
  );
  const cutDragStartOffsetRef = useRef<number>(0);
  const cutCreationAnchorRef = useRef<number>(0);

  // Dragging logic for markers
  const draggingMarkerIdRef = useRef<string | null>(null);

  const handleTimelineMouseDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (!containerRef.current || !playerRef.current || duration <= 0) return;

      isScrubbingRef.current = true;
      const rect = containerRef.current.getBoundingClientRect();
      const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
      const time = (x / rect.width) * duration;

      lastScrubTimeRef.current = time;
      (playerRef.current as HTMLVideoElement).currentTime = time;
    },
    [containerRef, playerRef, duration, lastScrubTimeRef],
  );

  const startDrag = useCallback(
    (e: React.PointerEvent, id: string, type: "start" | "end" | "both") => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.stopPropagation();
      draggingIdRef.current = id;
      setDraggingMaskId(id);
      draggingTypeRef.current = type;
      dragStartOffsetRef.current = e.clientX;
    },
    [],
  );

  const startCutDrag = useCallback(
    (e: React.PointerEvent, id: string, type: "start" | "end" | "both") => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.stopPropagation();
      draggingCutIdRef.current = id;
      draggingCutTypeRef.current = type;
      cutDragStartOffsetRef.current = e.clientX;
    },
    [],
  );

  const startMarkerDrag = useCallback((e: React.PointerEvent, id: string) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.stopPropagation();
    draggingMarkerIdRef.current = id;
  }, []);

  const handleCutsTrackMouseDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (!containerRef.current || !playerRef.current || duration <= 0) return;

      // Prevent overlapping with existing cuts dragging
      if (e.target !== e.currentTarget) return;

      // Create cut exactly where the mouse is clicked
      const rect = containerRef.current.getBoundingClientRect();
      const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
      const startTime = (x / rect.width) * duration;

      lastScrubTimeRef.current = startTime;
      (playerRef.current as HTMLVideoElement).currentTime = startTime;

      const newCutId = Math.random().toString(36).substring(7);
      setCuts((prev) => [
        ...prev,
        { id: newCutId, startTime, endTime: startTime },
      ]);

      // Start dragging immediately in create mode
      draggingCutIdRef.current = newCutId;
      draggingCutTypeRef.current = "create";
      cutCreationAnchorRef.current = startTime;
      cutDragStartOffsetRef.current = e.clientX;
    },
    [containerRef, playerRef, duration, setCuts, lastScrubTimeRef],
  );

  useEffect(() => {
    const onMouseMove = (e: PointerEvent) => {
      if (!containerRef.current || duration <= 0) return;

      const rect = containerRef.current.getBoundingClientRect();
      const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
      let timeAtCursor = (x / rect.width) * duration;

      // Magnetic Snapping (for mask/cut edges)
      if (
        draggingTypeRef.current === "start" ||
        draggingTypeRef.current === "end" ||
        draggingCutTypeRef.current === "start" ||
        draggingCutTypeRef.current === "end"
      ) {
        const snapThreshold = (5 / rect.width) * duration; // 5 pixels
        let minDistance = Infinity;
        let snapTime = timeAtCursor;
        for (const m of markers) {
          const dist = Math.abs(m.time - timeAtCursor);
          if (dist < snapThreshold && dist < minDistance) {
            minDistance = dist;
            snapTime = m.time;
          }
        }

        timeAtCursor = snapTime;
      }

      // Throttle heavy native video seeks
      const seekVideo = (time: number) => {
        const now = performance.now();
        if (now - lastVideoSeekRef.current > 60 && playerRef.current) {
          (playerRef.current as HTMLVideoElement).currentTime = time;
          lastVideoSeekRef.current = now;
        }
      };

      // Marker Dragging
      if (draggingMarkerIdRef.current) {
        setMarkers((prev) =>
          prev.map((m) =>
            m.id === draggingMarkerIdRef.current
              ? { ...m, time: timeAtCursor }
              : m,
          ),
        );
        lastScrubTimeRef.current = timeAtCursor;
        seekVideo(timeAtCursor);
      }

      // Timeline Scrubbing
      if (isScrubbingRef.current && playerRef.current) {
        lastScrubTimeRef.current = timeAtCursor;
        seekVideo(timeAtCursor);
      }

      // Mask Dragging
      if (draggingIdRef.current && draggingTypeRef.current) {
        const dt =
          ((e.clientX - dragStartOffsetRef.current) / rect.width) * duration;

        if (Math.abs(dt) < 0.001) return; // Prevent unnecessary re-renders when just scrolling vertically

        dragStartOffsetRef.current = e.clientX;

        setMasks((prev) =>
          prev.map((m) => {
            if (m.id !== draggingIdRef.current) return m;

            if (draggingTypeRef.current === "start") {
              const newStart = Math.max(0, Math.min(timeAtCursor, m.endTime));
              lastScrubTimeRef.current = newStart;
              seekVideo(newStart);
              return { ...m, startTime: newStart };
            }
            if (draggingTypeRef.current === "end") {
              const newEnd = Math.max(
                m.startTime,
                Math.min(timeAtCursor, duration),
              );
              lastScrubTimeRef.current = newEnd;
              seekVideo(newEnd);
              return { ...m, endTime: newEnd };
            }
            if (draggingTypeRef.current === "both") {
              let newStart = m.startTime + dt;
              let newEnd = m.endTime + dt;

              if (newStart < 0) {
                newEnd -= newStart;
                newStart = 0;
              }
              if (newEnd > duration) {
                newStart -= newEnd - duration;
                newEnd = duration;
              }

              lastScrubTimeRef.current = newStart;
              seekVideo(newStart);
              return {
                ...m,
                startTime: Math.max(0, newStart),
                endTime: Math.min(duration, newEnd),
              };
            }
            return m;
          }),
        );
      }

      // Cut Dragging
      if (draggingCutIdRef.current && draggingCutTypeRef.current) {
        const dt =
          ((e.clientX - cutDragStartOffsetRef.current) / rect.width) * duration;

        if (Math.abs(dt) < 0.001) return; // Prevent unnecessary re-renders when just scrolling vertically

        cutDragStartOffsetRef.current = e.clientX;

        setCuts((prev) =>
          prev.map((c) => {
            if (c.id !== draggingCutIdRef.current) return c;

            if (draggingCutTypeRef.current === "create") {
              const anchor = cutCreationAnchorRef.current;
              const draggingLeft = timeAtCursor < anchor;

              if (draggingLeft) {
                // Anchor is the RIGHT end — fixed. Only left end follows cursor.
                const fixedEnd = Math.min(duration, anchor);
                const newStart = Math.max(0, Math.min(timeAtCursor, fixedEnd));
                lastScrubTimeRef.current = newStart;
                seekVideo(newStart);
                return { ...c, startTime: newStart, endTime: fixedEnd };
              } else {
                // Anchor is the LEFT end — fixed. Only right end follows cursor.
                const fixedStart = Math.max(0, anchor);
                const newEnd = Math.min(
                  duration,
                  Math.max(timeAtCursor, fixedStart),
                );
                lastScrubTimeRef.current = newEnd;
                seekVideo(newEnd);
                return { ...c, startTime: fixedStart, endTime: newEnd };
              }
            }

            const others = prev.filter((o) => o.id !== c.id);
            const leftBounds = others
              .filter((o) => o.endTime <= c.startTime + 0.01)
              .map((o) => o.endTime);
            const rightBounds = others
              .filter((o) => o.startTime >= c.endTime - 0.01)
              .map((o) => o.startTime);
            const minBound =
              leftBounds.length > 0 ? Math.max(...leftBounds) : 0;
            const maxBound =
              rightBounds.length > 0 ? Math.min(...rightBounds) : duration;

            if (draggingCutTypeRef.current === "start") {
              const newStart = Math.max(
                minBound,
                Math.min(timeAtCursor, c.endTime - 0.001),
              );
              lastScrubTimeRef.current = newStart;
              seekVideo(newStart);
              return { ...c, startTime: newStart };
            }
            if (draggingCutTypeRef.current === "end") {
              const newEnd = Math.max(
                c.startTime + 0.001,
                Math.min(timeAtCursor, maxBound),
              );
              lastScrubTimeRef.current = newEnd;
              seekVideo(newEnd);
              return { ...c, endTime: newEnd };
            }
            if (draggingCutTypeRef.current === "both") {
              const width = c.endTime - c.startTime;
              let newStart = c.startTime + dt;
              newStart = Math.max(
                minBound,
                Math.min(newStart, maxBound - width),
              );
              const newEnd = newStart + width;

              lastScrubTimeRef.current = newStart;
              seekVideo(newStart);
              return {
                ...c,
                startTime: Math.max(0, newStart),
                endTime: Math.min(duration, newEnd),
              };
            }
            return c;
          }),
        );
      }
    };

    const onMouseUp = () => {
      // If we were scrubbing, ensure the final video frame perfectly matches the drop location
      if (
        (isScrubbingRef.current ||
          draggingIdRef.current ||
          draggingCutIdRef.current ||
          draggingMarkerIdRef.current) &&
        lastScrubTimeRef.current !== undefined &&
        playerRef.current
      ) {
        (playerRef.current as HTMLVideoElement).currentTime =
          lastScrubTimeRef.current;
      }

      // Cleanup masks and cuts that have been shrunk to 0 (achieved via snapping).
      // We require cuts/masks to be at least 5 pixels wide to prevent accidental creation when scrolling vertically on mobile.
      let threshold = 0.01;
      if (containerRef.current && duration > 0) {
        threshold =
          (5 / containerRef.current.getBoundingClientRect().width) * duration;
      }
      if (draggingCutIdRef.current) {
        setCuts((prev) =>
          prev.filter((c) => c.endTime - c.startTime >= threshold),
        );
      }
      if (draggingIdRef.current) {
        setMasks((prev) =>
          prev.filter((m) => m.endTime - m.startTime >= threshold),
        );
      }

      isScrubbingRef.current = false;
      draggingIdRef.current = null;
      setDraggingMaskId(null);
      draggingTypeRef.current = null;

      draggingCutIdRef.current = null;
      draggingCutTypeRef.current = null;
      draggingMarkerIdRef.current = null;

      lastScrubTimeRef.current = undefined;
    };

    document.addEventListener("pointermove", onMouseMove);
    document.addEventListener("pointerup", onMouseUp);
    document.addEventListener("pointercancel", onMouseUp);
    return () => {
      document.removeEventListener("pointermove", onMouseMove);
      document.removeEventListener("pointerup", onMouseUp);
      document.removeEventListener("pointercancel", onMouseUp);
    };
  }, [
    duration,
    setMasks,
    setCuts,
    setMarkers,
    markers,
    playerRef,
    containerRef,
    lastScrubTimeRef,
  ]);

  return {
    handleTimelineMouseDown,
    handleCutsTrackMouseDown,
    startDrag,
    startCutDrag,
    startMarkerDrag,
    draggingMaskId,
  };
}
