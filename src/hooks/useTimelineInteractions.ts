import {
  useEffect,
  useRef,
  useState,
  useCallback,
  PointerEvent as ReactPointerEvent,
} from "react";
import { useEditorStore } from "@/store/editorStore";
import { UseTimelineInteractionsProps } from "@/utils/types";
import { calculateTimeFromPosition } from "@/utils/timeline";

export function useTimelineInteractions({
  containerRef,
  playerRef,
  duration,
  markers,
  setMarkers,
  setMasks,
  setCuts,
  lastScrubTimeRef,
  scrollContainerRef,
}: UseTimelineInteractionsProps) {
  const isScrubbingRef = useRef(false);
  const rulerPanStartRef = useRef<{
    clientX: number;
    scrollLeft: number;
  } | null>(null);

  const markersRef = useRef(markers);
  markersRef.current = markers;

  const draggingIdRef = useRef<string | null>(null);
  const [draggingMaskId, setDraggingMaskId] = useState<string | null>(null);
  const draggingTypeRef = useRef<"start" | "end" | "both" | null>(null);
  const dragStartOffsetRef = useRef<number>(0);
  const lastVideoSeekRef = useRef<number>(0);

  // Throttle heavy native video seeks
  const seekVideo = useCallback(
    (time: number) => {
      const video =
        playerRef.current instanceof HTMLVideoElement
          ? playerRef.current
          : null;
      if (!video) return;

      if (Math.abs(video.currentTime - time) < 0.001) return;

      const now = performance.now();
      if (now - lastVideoSeekRef.current > 60) {
        video.currentTime = time;
        lastVideoSeekRef.current = now;
      }
    },
    [playerRef],
  );

  // Dragging logic for cuts
  const draggingCutIdRef = useRef<string | null>(null);
  const draggingCutTypeRef = useRef<"start" | "end" | "both" | "create" | null>(
    null,
  );
  const cutDragStartOffsetRef = useRef<number>(0);
  const cutCreationAnchorRef = useRef<number>(0);
  const cutCreateInitialXRef = useRef<number>(0);
  const hasCutDragMovedRef = useRef<boolean>(false);
  const pendingCutTapRef = useRef<{
    clientX: number;
    startTime: number;
  } | null>(null);

  // Dragging logic for markers
  const draggingMarkerIdRef = useRef<string | null>(null);
  const lastRulerTapRef = useRef<number>(0);

  const handleTimelineMouseDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (!containerRef.current || !playerRef.current || duration <= 0) return;

      // Start scrubbing immediately when touching the ruler
      isScrubbingRef.current = true;

      const rect = containerRef.current.getBoundingClientRect();
      const time = calculateTimeFromPosition(e.clientX, rect, duration);

      // Long press detection for clearing all markers
      const startX = e.clientX;
      const startY = e.clientY;
      let isLongPressCancelled = false;

      const longPressTimer = setTimeout(() => {
        if (!isLongPressCancelled && markersRef.current.length > 0) {
          isScrubbingRef.current = false;
          lastScrubTimeRef.current = undefined;
          document.removeEventListener("pointerup", cancelLongPress);
          document.removeEventListener("pointercancel", cancelLongPress);
          document.removeEventListener("pointermove", handleMove);

          if (window.confirm("Clear all markers?")) {
            setMarkers([]);
          }
        }
      }, 600); // 600ms long press

      const cancelLongPress = () => {
        isLongPressCancelled = true;
        clearTimeout(longPressTimer);
        document.removeEventListener("pointerup", cancelLongPress);
        document.removeEventListener("pointercancel", cancelLongPress);
        document.removeEventListener("pointermove", handleMove);
      };

      const handleMove = (moveEvent: PointerEvent) => {
        if (
          Math.abs(moveEvent.clientX - startX) > 5 ||
          Math.abs(moveEvent.clientY - startY) > 5
        ) {
          cancelLongPress();
        }
      };

      document.addEventListener("pointerup", cancelLongPress);
      document.addEventListener("pointercancel", cancelLongPress);
      document.addEventListener("pointermove", handleMove);

      const now = Date.now();
      if (now - lastRulerTapRef.current < 300) {
        // Double-tap detected!
        setMarkers((prev) => [
          ...prev,
          { id: Math.random().toString(36).substring(7), time },
        ]);
        lastRulerTapRef.current = 0; // reset
      } else {
        lastRulerTapRef.current = now;
      }

      lastScrubTimeRef.current = time;
      seekVideo(time);
    },
    [
      containerRef,
      playerRef,
      duration,
      lastScrubTimeRef,
      setMarkers,
      seekVideo,
    ],
  );

  const startDrag = useCallback(
    (e: ReactPointerEvent, id: string, type: "start" | "end" | "both") => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      draggingIdRef.current = id;
      setDraggingMaskId(id);
      draggingTypeRef.current = type;
      dragStartOffsetRef.current = e.clientX;
    },
    [],
  );

  const startCutDrag = useCallback(
    (e: ReactPointerEvent, id: string, type: "start" | "end" | "both") => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      draggingCutIdRef.current = id;
      draggingCutTypeRef.current = type;
      cutDragStartOffsetRef.current = e.clientX;
    },
    [],
  );

  const startMarkerDrag = useCallback((e: ReactPointerEvent, id: string) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingMarkerIdRef.current = id;
  }, []);

  const handleCutsTrackMouseDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (!containerRef.current || !playerRef.current || duration <= 0) return;

      // Prevent overlapping with existing cuts dragging
      if (e.target !== e.currentTarget) return;

      const rect = containerRef.current.getBoundingClientRect();
      const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
      const startTime = (x / rect.width) * duration;

      // Prevent overlapping with existing cuts: do not create inside an existing cut
      const existingCuts = useEditorStore.getState().cuts;
      const insideExistingCut = existingCuts.some(
        (c) => startTime > c.startTime && startTime < c.endTime,
      );
      if (insideExistingCut) return;

      if (e.pointerType === "touch") {
        // Drag tolerance: Don't create yet, wait for pointer up
        pendingCutTapRef.current = { clientX: e.clientX, startTime };
        return;
      }

      // Mouse: Create cut exactly where the mouse is clicked
      lastScrubTimeRef.current = startTime;
      seekVideo(startTime);

      const newCutId = Math.random().toString(36).substring(7);
      setCuts((prev) => [
        ...prev,
        { id: newCutId, startTime, endTime: startTime },
      ]);

      // Start dragging immediately in create mode
      e.currentTarget.setPointerCapture(e.pointerId);
      draggingCutIdRef.current = newCutId;
      draggingCutTypeRef.current = "create";
      cutCreationAnchorRef.current = startTime;
      cutCreateInitialXRef.current = e.clientX;
      cutDragStartOffsetRef.current = e.clientX;
      hasCutDragMovedRef.current = false;
    },
    [containerRef, playerRef, duration, setCuts, lastScrubTimeRef, seekVideo],
  );

  useEffect(() => {
    let autoScrollRaf: number | null = null;
    let currentMouseX = 0;

    const autoScrollLoop = () => {
      if (
        (draggingIdRef.current ||
          draggingCutIdRef.current ||
          draggingMarkerIdRef.current ||
          isScrubbingRef.current) &&
        scrollContainerRef?.current
      ) {
        const scrollContainer = scrollContainerRef.current;
        const rect = scrollContainer.getBoundingClientRect();
        const edgeThreshold = 40;
        const maxScrollSpeed = 15;
        let scrollDelta = 0;

        if (currentMouseX < rect.left + edgeThreshold) {
          // Calculate speed based on how close to the edge (0 to maxScrollSpeed)
          const distance = Math.max(0, currentMouseX - rect.left);
          scrollDelta = -maxScrollSpeed * (1 - distance / edgeThreshold);
        } else if (currentMouseX > rect.right - edgeThreshold) {
          const distance = Math.max(0, rect.right - currentMouseX);
          scrollDelta = maxScrollSpeed * (1 - distance / edgeThreshold);
        }

        if (scrollDelta !== 0) {
          scrollContainer.scrollLeft += scrollDelta;
        }
      }
      autoScrollRaf = requestAnimationFrame(autoScrollLoop);
    };
    autoScrollRaf = requestAnimationFrame(autoScrollLoop);

    const onMouseMove = (e: PointerEvent) => {
      // If mouse button was released outside window or during screenshot/blur, stop dragging
      if (e.buttons === 0) {
        if (
          isScrubbingRef.current ||
          draggingIdRef.current ||
          draggingCutIdRef.current ||
          draggingMarkerIdRef.current
        ) {
          onMouseUp(e);
          return;
        }
      }

      currentMouseX = e.clientX;

      // Ruler Panning has been replaced with Scrubbing

      if (!containerRef.current || duration <= 0) return;

      const rect = containerRef.current.getBoundingClientRect();
      const timeAtCursor = calculateTimeFromPosition(e.clientX, rect, duration);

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
              if (timeAtCursor <= m.endTime) {
                const newStart = Math.max(0, timeAtCursor);
                lastScrubTimeRef.current = newStart;
                seekVideo(newStart);
                return { ...m, startTime: newStart };
              } else {
                const newEnd = Math.min(duration, timeAtCursor);
                draggingTypeRef.current = "end";
                lastScrubTimeRef.current = newEnd;
                seekVideo(newEnd);
                return { ...m, startTime: m.endTime, endTime: newEnd };
              }
            }
            if (draggingTypeRef.current === "end") {
              if (timeAtCursor >= m.startTime) {
                const newEnd = Math.min(duration, timeAtCursor);
                lastScrubTimeRef.current = newEnd;
                seekVideo(newEnd);
                return { ...m, endTime: newEnd };
              } else {
                const newStart = Math.max(0, timeAtCursor);
                draggingTypeRef.current = "start";
                lastScrubTimeRef.current = newStart;
                seekVideo(newStart);
                return { ...m, startTime: newStart, endTime: m.startTime };
              }
            }
            if (draggingTypeRef.current === "both") {
              const width = m.endTime - m.startTime;
              let newStart = m.startTime + dt;
              let newEnd = m.endTime + dt;

              if (newStart < 0) {
                newStart = 0;
                newEnd = Math.min(duration, width);
              }
              if (newEnd > duration) {
                newEnd = duration;
                newStart = Math.max(0, duration - width);
              }

              lastScrubTimeRef.current = newStart;
              seekVideo(newStart);
              return {
                ...m,
                startTime: newStart,
                endTime: newEnd,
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
              const others = prev.filter((o) => o.id !== c.id);
              const leftBounds = others
                .filter((o) => o.endTime <= anchor)
                .map((o) => o.endTime);
              const rightBounds = others
                .filter((o) => o.startTime >= anchor)
                .map((o) => o.startTime);
              const minBound =
                leftBounds.length > 0 ? Math.max(...leftBounds) : 0;
              const maxBound =
                rightBounds.length > 0 ? Math.min(...rightBounds) : duration;

              const draggingLeft = timeAtCursor < anchor;

              if (timeAtCursor === anchor) {
                lastScrubTimeRef.current = anchor;
                seekVideo(anchor);
                return { ...c, startTime: anchor, endTime: anchor };
              }

              if (draggingLeft) {
                // Anchor is the RIGHT end — fixed. Only left end follows cursor, bounded by minBound.
                const fixedEnd = Math.min(maxBound, anchor);
                const newStart = Math.max(
                  minBound,
                  Math.min(timeAtCursor, fixedEnd),
                );
                lastScrubTimeRef.current = newStart;
                seekVideo(newStart);
                return { ...c, startTime: newStart, endTime: fixedEnd };
              } else {
                // Anchor is the LEFT end — fixed. Only right end follows cursor, bounded by maxBound.
                const fixedStart = Math.max(minBound, anchor);
                const newEnd = Math.min(
                  maxBound,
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
              if (timeAtCursor <= c.endTime) {
                const newStart = Math.max(minBound, timeAtCursor);
                lastScrubTimeRef.current = newStart;
                seekVideo(newStart);
                return { ...c, startTime: newStart };
              } else {
                // Cross over! Dragging past endTime turns this handle into the end handle
                const newEnd = Math.min(maxBound, timeAtCursor);
                draggingCutTypeRef.current = "end";
                lastScrubTimeRef.current = newEnd;
                seekVideo(newEnd);
                return { ...c, startTime: c.endTime, endTime: newEnd };
              }
            }
            if (draggingCutTypeRef.current === "end") {
              if (timeAtCursor >= c.startTime) {
                const newEnd = Math.min(maxBound, timeAtCursor);
                lastScrubTimeRef.current = newEnd;
                seekVideo(newEnd);
                return { ...c, endTime: newEnd };
              } else {
                // Cross over! Dragging before startTime turns this handle into the start handle
                const newStart = Math.max(minBound, timeAtCursor);
                draggingCutTypeRef.current = "start";
                lastScrubTimeRef.current = newStart;
                seekVideo(newStart);
                return { ...c, startTime: newStart, endTime: c.startTime };
              }
            }
            if (draggingCutTypeRef.current === "both") {
              const width = c.endTime - c.startTime;
              const newStart = Math.max(
                minBound,
                Math.min(c.startTime + dt, maxBound - width),
              );
              const newEnd = Math.min(maxBound, newStart + width);

              const scrubTime = newStart;
              lastScrubTimeRef.current = scrubTime;
              seekVideo(scrubTime);
              return {
                ...c,
                startTime: Math.max(0, newStart),
                endTime: Math.min(duration, newEnd),
              };
            }
            return c;
          }),
        );

        if (
          draggingCutTypeRef.current === "create" &&
          !hasCutDragMovedRef.current &&
          Math.abs(e.clientX - cutCreateInitialXRef.current) > 3
        ) {
          hasCutDragMovedRef.current = true;
        }
      }
    };

    const onMouseUp = (e?: PointerEvent | Event) => {
      if (pendingCutTapRef.current) {
        if (
          e instanceof PointerEvent &&
          Math.abs(e.clientX - pendingCutTapRef.current.clientX) < 5
        ) {
          // It was a clean tap! Create the cut!
          const startTime = pendingCutTapRef.current.startTime;
          const newCutId = Math.random().toString(36).substring(7);
          const zoom = useEditorStore.getState().zoom || 1;
          const targetLength = Math.min(duration, (duration * 0.15) / zoom);
          const endTime = Math.min(duration, startTime + targetLength);
          setCuts((prev) => [...prev, { id: newCutId, startTime, endTime }]);
          lastScrubTimeRef.current = startTime;
          seekVideo(startTime);
        }
        pendingCutTapRef.current = null;
      }

      const cw = containerRef.current?.getBoundingClientRect().width || 0;
      const pxDuration = cw > 0 && duration > 0 ? duration / cw : 0;
      const threshold = Math.max(0.001, pxDuration * 2);

      // Snap-on-Drop: On release, if near an adjacent mask/cut edge, lock to exact 0 delta
      if (pxDuration > 0 && (draggingIdRef.current || isScrubbingRef.current)) {
        const dropSnapTolerance = pxDuration * 1.5;
        const { masks: currentMasks, cuts: currentCuts } =
          useEditorStore.getState();

        const findClosest = (val: number, excludeMaskId?: string) => {
          let closest: number | null = null;
          let minDiff = dropSnapTolerance;
          for (const m of currentMasks) {
            if (m.id === excludeMaskId) continue;
            const dStart = Math.abs(val - m.startTime);
            if (dStart <= minDiff) {
              minDiff = dStart;
              closest = m.startTime;
            }
            const dEnd = Math.abs(val - m.endTime);
            if (dEnd <= minDiff) {
              minDiff = dEnd;
              closest = m.endTime;
            }
          }
          for (const c of currentCuts) {
            const dStart = Math.abs(val - c.startTime);
            if (dStart <= minDiff) {
              minDiff = dStart;
              closest = c.startTime;
            }
            const dEnd = Math.abs(val - c.endTime);
            if (dEnd <= minDiff) {
              minDiff = dEnd;
              closest = c.endTime;
            }
          }
          return closest;
        };

        if (draggingIdRef.current) {
          const draggedId = draggingIdRef.current;
          const dragType = draggingTypeRef.current;
          const targetMask = currentMasks.find((m) => m.id === draggedId);

          if (targetMask) {
            let newStart = targetMask.startTime;
            let newEnd = targetMask.endTime;
            let snappedPoint: number | null = null;

            if (dragType === "start") {
              const match = findClosest(targetMask.startTime, draggedId);
              if (match !== null && match <= targetMask.endTime) {
                newStart = match;
                snappedPoint = match;
              }
            } else if (dragType === "end") {
              const match = findClosest(targetMask.endTime, draggedId);
              if (match !== null && match >= targetMask.startTime) {
                newEnd = match;
                snappedPoint = match;
              }
            } else if (dragType === "both") {
              const len = targetMask.endTime - targetMask.startTime;
              const matchStart = findClosest(targetMask.startTime, draggedId);
              const matchEnd = findClosest(targetMask.endTime, draggedId);
              const diffStart =
                matchStart !== null
                  ? Math.abs(targetMask.startTime - matchStart)
                  : Infinity;
              const diffEnd =
                matchEnd !== null
                  ? Math.abs(targetMask.endTime - matchEnd)
                  : Infinity;

              if (matchStart !== null && diffStart <= diffEnd) {
                newStart = matchStart;
                newEnd = matchStart + len;
                snappedPoint = matchStart;
              } else if (matchEnd !== null) {
                newEnd = matchEnd;
                newStart = Math.max(0, matchEnd - len);
                snappedPoint = matchEnd;
              }
            }

            if (snappedPoint !== null) {
              setMasks((prev) =>
                prev.map((m) =>
                  m.id === draggedId
                    ? { ...m, startTime: newStart, endTime: newEnd }
                    : m,
                ),
              );
              lastScrubTimeRef.current = snappedPoint;
            }
          }
        }

        if (isScrubbingRef.current && lastScrubTimeRef.current !== undefined) {
          const match = findClosest(lastScrubTimeRef.current);
          if (match !== null) {
            lastScrubTimeRef.current = match;
          }
        }
      }

      // If we were scrubbing, ensure the final video frame perfectly matches the drop location
      if (
        (isScrubbingRef.current ||
          draggingIdRef.current ||
          draggingCutIdRef.current ||
          draggingMarkerIdRef.current) &&
        lastScrubTimeRef.current !== undefined &&
        playerRef.current
      ) {
        seekVideo(lastScrubTimeRef.current);
      }

      if (draggingCutIdRef.current) {
        setCuts((prev) =>
          prev.filter((c) => c.endTime - c.startTime > threshold),
        );
      }
      if (draggingIdRef.current) {
        setMasks((prev) =>
          prev.filter((m) => m.endTime - m.startTime > threshold),
        );
      }

      hasCutDragMovedRef.current = false;
      isScrubbingRef.current = false;
      rulerPanStartRef.current = null;
      draggingIdRef.current = null;
      setDraggingMaskId(null);
      draggingTypeRef.current = null;

      draggingCutIdRef.current = null;
      draggingCutTypeRef.current = null;
      // If playing, clear scrub time; if paused, latch the user's placed time to prevent hardware decoder PTS drift
      if (
        playerRef.current instanceof HTMLVideoElement &&
        !playerRef.current.paused
      ) {
        lastScrubTimeRef.current = undefined;
      }
    };

    document.addEventListener("pointermove", onMouseMove);
    document.addEventListener("pointerup", onMouseUp);
    document.addEventListener("pointercancel", onMouseUp);
    window.addEventListener("blur", onMouseUp);
    return () => {
      if (autoScrollRaf) cancelAnimationFrame(autoScrollRaf);
      document.removeEventListener("pointermove", onMouseMove);
      document.removeEventListener("pointerup", onMouseUp);
      document.removeEventListener("pointercancel", onMouseUp);
      window.removeEventListener("blur", onMouseUp);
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
    scrollContainerRef,
    seekVideo,
  ]);

  return {
    handleTimelineMouseDown,
    handleCutsTrackMouseDown,
    startDrag,
    startCutDrag,
    startMarkerDrag,
    draggingMaskId,
    draggingCutIdRef,
    draggingCutTypeRef,
    hasCutDragMovedRef,
    draggingIdRef,
    draggingTypeRef,
  };
}
