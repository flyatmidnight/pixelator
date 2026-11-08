import {
  useEffect,
  useRef,
  useState,
  useCallback,
  PointerEvent as ReactPointerEvent,
  Dispatch,
  SetStateAction,
} from "react";
import { useEditorStore } from "@/store/editorStore";
import type {
  UseTimelineInteractionsProps,
  PanPosition,
  RegionDragHandle,
  UseTimelineInteractionsResult,
} from "@/utils/types";
import {
  calculateTimeFromPosition,
  updateRegionTimeBounds,
  setDragCursor,
} from "@/utils/timeline";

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
}: UseTimelineInteractionsProps): UseTimelineInteractionsResult {
  const isScrubbingRef = useRef(false);
  const rulerPanStartRef = useRef<PanPosition | null>(null);

  const markersRef = useRef(markers);
  markersRef.current = markers;

  const draggingIdRef = useRef<string | null>(null);
  const [draggingMaskId, setDraggingMaskId] = useState<string | null>(null);
  const draggingTypeRef = useRef<RegionDragHandle | null>(null);
  const dragStartOffsetRef = useRef<number>(0);
  const lastVideoSeekRef = useRef<number>(0);

  // Throttle video seeks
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

  const draggingCutIdRef = useRef<string | null>(null);
  const draggingCutTypeRef = useRef<RegionDragHandle | null>(null);
  const cutDragStartOffsetRef = useRef<number>(0);
  const cutDragHandleOffsetRef = useRef<number>(0);
  const maskDragHandleOffsetRef = useRef<number>(0);
  const cutCreationAnchorRef = useRef<number>(0);
  const cutCreateInitialXRef = useRef<number>(0);
  const hasCutDragMovedRef = useRef<boolean>(false);
  const pendingCutCreateRef = useRef<{
    clientX: number;
    clientY: number;
    startTime: number;
    pointerType: string;
  } | null>(null);

  const draggingMarkerIdRef = useRef<string | null>(null);
  const lastRulerTapRef = useRef<number>(0);
  const bothDragActiveSideRef = useRef<"start" | "end" | null>(null);
  const dragInitialXRef = useRef<number>(0);

  const handleTimelineMouseDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (!containerRef.current || !playerRef.current || duration <= 0) return;

      isScrubbingRef.current = true;

      const rect = containerRef.current.getBoundingClientRect();
      const time = calculateTimeFromPosition(e.clientX, rect, duration);

      // Long press to clear markers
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
      }, 600);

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
        setMarkers((prev) => [
          ...prev,
          { id: Math.random().toString(36).substring(7), time },
        ]);
        lastRulerTapRef.current = 0;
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
    (e: ReactPointerEvent, id: string, type: RegionDragHandle) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.stopPropagation();
      draggingIdRef.current = id;
      setDraggingMaskId(id);
      draggingTypeRef.current = type;
      dragStartOffsetRef.current = e.clientX;
      dragInitialXRef.current = e.clientX;
      setDragCursor(type === "both" ? "grabbing" : "col-resize");

      if (containerRef.current && duration > 0) {
        const rect = containerRef.current.getBoundingClientRect();
        const timeAtCursor = calculateTimeFromPosition(
          e.clientX,
          rect,
          duration,
          0,
        );
        const mask = useEditorStore.getState().masks.find((m) => m.id === id);
        if (mask) {
          if (type === "start") {
            maskDragHandleOffsetRef.current = mask.startTime - timeAtCursor;
            lastScrubTimeRef.current = mask.startTime;
            seekVideo(mask.startTime);
          } else if (type === "end") {
            maskDragHandleOffsetRef.current = mask.endTime - timeAtCursor;
            lastScrubTimeRef.current = mask.endTime;
            seekVideo(mask.endTime);
          } else {
            maskDragHandleOffsetRef.current = 0;
            bothDragActiveSideRef.current = null;
          }
        }
      }
    },
    [containerRef, duration, lastScrubTimeRef, seekVideo],
  );

  const startCutDrag = useCallback(
    (e: ReactPointerEvent, id: string, type: RegionDragHandle) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.stopPropagation();
      draggingCutIdRef.current = id;
      draggingCutTypeRef.current = type;
      cutDragStartOffsetRef.current = e.clientX;
      dragInitialXRef.current = e.clientX;
      setDragCursor(type === "both" ? "grabbing" : "col-resize");

      if (containerRef.current && duration > 0) {
        const rect = containerRef.current.getBoundingClientRect();
        const timeAtCursor = calculateTimeFromPosition(
          e.clientX,
          rect,
          duration,
          0,
        );
        const cut = useEditorStore.getState().cuts.find((c) => c.id === id);
        if (cut) {
          if (type === "start") {
            cutDragHandleOffsetRef.current = cut.startTime - timeAtCursor;
            lastScrubTimeRef.current = cut.startTime;
            seekVideo(cut.startTime);
          } else if (type === "end") {
            cutDragHandleOffsetRef.current = cut.endTime - timeAtCursor;
            lastScrubTimeRef.current = cut.endTime;
            seekVideo(cut.endTime);
          } else {
            cutDragHandleOffsetRef.current = 0;
            bothDragActiveSideRef.current = null;
          }
        }
      }
    },
    [containerRef, duration, lastScrubTimeRef, seekVideo],
  );

  const startMarkerDrag = useCallback((e: ReactPointerEvent, id: string) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.stopPropagation();
    draggingMarkerIdRef.current = id;
    setDragCursor("ew-resize");
  }, []);

  const handleCutsTrackMouseDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (!containerRef.current || !playerRef.current || duration <= 0) return;

      if (e.target !== e.currentTarget) return;

      const rect = containerRef.current.getBoundingClientRect();
      const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
      const startTime = (x / rect.width) * duration;

      const existingCuts = useEditorStore.getState().cuts;
      const insideExistingCut = existingCuts.some(
        (c) => startTime > c.startTime && startTime < c.endTime,
      );
      if (insideExistingCut) return;

      lastScrubTimeRef.current = startTime;
      seekVideo(startTime);

      // Record anchor; cut is created once drag begins
      pendingCutCreateRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        startTime,
        pointerType: e.pointerType,
      };
    },
    [containerRef, playerRef, duration, lastScrubTimeRef, seekVideo],
  );

  useEffect(() => {
    let autoScrollRaf: number | null = null;
    let currentMouseX = 0;

    const scrollContainer = scrollContainerRef?.current;
    const handleScroll = () => {
      pendingCutCreateRef.current = null;
    };
    scrollContainer?.addEventListener("scroll", handleScroll, {
      passive: true,
    });

    const autoScrollLoop = () => {
      if (
        (draggingIdRef.current ||
          draggingCutIdRef.current ||
          draggingMarkerIdRef.current ||
          isScrubbingRef.current) &&
        scrollContainerRef?.current
      ) {
        const scrollContainer = scrollContainerRef.current;
        const maxScroll =
          scrollContainer.scrollWidth - scrollContainer.clientWidth;

        if (maxScroll > 1) {
          const rect = scrollContainer.getBoundingClientRect();
          const edgeThreshold = 40;
          const maxScrollSpeed = 15;
          let scrollDelta = 0;

          if (
            currentMouseX < rect.left + edgeThreshold &&
            scrollContainer.scrollLeft > 0
          ) {
            const distance = Math.max(0, currentMouseX - rect.left);
            scrollDelta = -maxScrollSpeed * (1 - distance / edgeThreshold);
          } else if (
            currentMouseX > rect.right - edgeThreshold &&
            scrollContainer.scrollLeft < maxScroll
          ) {
            const distance = Math.max(0, rect.right - currentMouseX);
            scrollDelta = maxScrollSpeed * (1 - distance / edgeThreshold);
          }

          if (scrollDelta !== 0) {
            scrollContainer.scrollLeft = Math.max(
              0,
              Math.min(scrollContainer.scrollLeft + scrollDelta, maxScroll),
            );
          }
        }
      }
      autoScrollRaf = requestAnimationFrame(autoScrollLoop);
    };
    autoScrollRaf = requestAnimationFrame(autoScrollLoop);

    const onMouseMove = (e: PointerEvent) => {
      // Stop drag if mouse released outside window
      if (e.buttons === 0) {
        if (
          isScrubbingRef.current ||
          draggingIdRef.current ||
          draggingCutIdRef.current ||
          draggingMarkerIdRef.current
        ) {
          onMouseUp();
          return;
        }
      }

      currentMouseX = e.clientX;

      if (!containerRef.current || duration <= 0) return;

      const rect = containerRef.current.getBoundingClientRect();
      const timeAtCursor = calculateTimeFromPosition(e.clientX, rect, duration);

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
        const deltaPx = e.clientX - dragStartOffsetRef.current;
        const dt = (deltaPx / rect.width) * duration;

        if (Math.abs(deltaPx) >= 1) {
          dragStartOffsetRef.current = e.clientX;
          if (draggingTypeRef.current === "both") {
            const totalDx = e.clientX - dragInitialXRef.current;
            if (deltaPx < 0 || totalDx < 0) {
              bothDragActiveSideRef.current = "start";
            } else if (deltaPx > 0 || totalDx > 0) {
              bothDragActiveSideRef.current = "end";
            }
          }

          const rawTime = calculateTimeFromPosition(
            e.clientX,
            rect,
            duration,
            0,
          );
          const effectiveTime =
            draggingTypeRef.current === "start" ||
            draggingTypeRef.current === "end"
              ? rawTime + maskDragHandleOffsetRef.current
              : rawTime;

          setMasks((prev) =>
            prev.map((m) => {
              if (m.id !== draggingIdRef.current || !draggingTypeRef.current) {
                return m;
              }

              const bounds = updateRegionTimeBounds({
                startTime: m.startTime,
                endTime: m.endTime,
                dragType: draggingTypeRef.current,
                timeAtCursor: effectiveTime,
                dt,
                minBound: 0,
                maxBound: duration,
                duration,
                leadingSide: bothDragActiveSideRef.current,
              });

              draggingTypeRef.current = bounds.newDragType;
              lastScrubTimeRef.current = bounds.scrubTime;
              seekVideo(bounds.scrubTime);
              return {
                ...m,
                startTime: bounds.startTime,
                endTime: bounds.endTime,
              };
            }),
          );
        }
      }

      // Cut creation on drag
      if (pendingCutCreateRef.current) {
        const dx = e.clientX - pendingCutCreateRef.current.clientX;
        const dy = e.clientY - pendingCutCreateRef.current.clientY;
        const isTouch = pendingCutCreateRef.current.pointerType === "touch";

        if (isTouch && Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
          pendingCutCreateRef.current = null;
        } else {
          const dragThreshold = isTouch ? 8 : 3;
          if (
            Math.abs(dx) >= dragThreshold &&
            (!isTouch || Math.abs(dx) > Math.abs(dy))
          ) {
            const initialStartTime = pendingCutCreateRef.current.startTime;
            const initialX = pendingCutCreateRef.current.clientX;
            pendingCutCreateRef.current = null;

            const newCutId = Math.random().toString(36).substring(7);
            setCuts((prev) => [
              ...prev,
              {
                id: newCutId,
                startTime: initialStartTime,
                endTime: initialStartTime,
              },
            ]);

            draggingCutIdRef.current = newCutId;
            draggingCutTypeRef.current = "create";
            cutCreationAnchorRef.current = initialStartTime;
            cutCreateInitialXRef.current = initialX;
            cutDragStartOffsetRef.current = initialX;
            hasCutDragMovedRef.current = true;
            lastScrubTimeRef.current = initialStartTime;
            seekVideo(initialStartTime);
          }
        }
      }

      if (draggingCutIdRef.current && draggingCutTypeRef.current) {
        const deltaPx = e.clientX - cutDragStartOffsetRef.current;
        const dt = (deltaPx / rect.width) * duration;

        if (Math.abs(deltaPx) < 1) return;

        cutDragStartOffsetRef.current = e.clientX;
        if (draggingCutTypeRef.current === "both") {
          const totalDx = e.clientX - dragInitialXRef.current;
          if (deltaPx < 0 || totalDx < 0) {
            bothDragActiveSideRef.current = "start";
          } else if (deltaPx > 0 || totalDx > 0) {
            bothDragActiveSideRef.current = "end";
          }
        }

        const rawTime = calculateTimeFromPosition(e.clientX, rect, duration, 0);
        const effectiveTime =
          draggingCutTypeRef.current === "start" ||
          draggingCutTypeRef.current === "end"
            ? rawTime + cutDragHandleOffsetRef.current
            : rawTime;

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

              const draggingLeft = effectiveTime < anchor;

              if (draggingLeft) {
                const fixedEnd = Math.min(maxBound, anchor);
                const newStart = Math.max(
                  minBound,
                  Math.min(effectiveTime, fixedEnd),
                );
                lastScrubTimeRef.current = newStart;
                seekVideo(newStart);
                return { ...c, startTime: newStart, endTime: fixedEnd };
              } else {
                const fixedStart = Math.max(minBound, anchor);
                const newEnd = Math.min(
                  maxBound,
                  Math.max(effectiveTime, fixedStart),
                );
                lastScrubTimeRef.current = newEnd;
                seekVideo(newEnd);
                return { ...c, startTime: fixedStart, endTime: newEnd };
              }
            }

            const others = prev.filter((o) => o.id !== c.id);
            const leftBounds = others
              .filter((o) => o.endTime <= c.startTime + 1e-4)
              .map((o) => o.endTime);
            const rightBounds = others
              .filter((o) => o.startTime >= c.endTime - 1e-4)
              .map((o) => o.startTime);
            const minBound =
              leftBounds.length > 0 ? Math.max(...leftBounds) : 0;
            const maxBound =
              rightBounds.length > 0 ? Math.min(...rightBounds) : duration;

            if (!draggingCutTypeRef.current) {
              return c;
            }

            const bounds = updateRegionTimeBounds({
              startTime: c.startTime,
              endTime: c.endTime,
              dragType: draggingCutTypeRef.current,
              timeAtCursor: effectiveTime,
              dt,
              minBound,
              maxBound,
              duration,
              leadingSide: bothDragActiveSideRef.current,
            });

            draggingCutTypeRef.current = bounds.newDragType;
            lastScrubTimeRef.current = bounds.scrubTime;
            seekVideo(bounds.scrubTime);
            return {
              ...c,
              startTime: bounds.startTime,
              endTime: bounds.endTime,
            };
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

    const onMouseUp = () => {
      pendingCutCreateRef.current = null;

      const cw = containerRef.current?.getBoundingClientRect().width || 0;
      const pxDuration = cw > 0 && duration > 0 ? duration / cw : 0;

      // Snap edges on drop
      if (
        pxDuration > 0 &&
        (draggingIdRef.current ||
          draggingCutIdRef.current ||
          isScrubbingRef.current)
      ) {
        const dropSnapTolerance = pxDuration * 1.5;
        const { masks: currentMasks, cuts: currentCuts } =
          useEditorStore.getState();

        const findClosest = (
          val: number,
          excludeId?: string,
          isCut: boolean = false,
        ) => {
          let closest: number | null = null;
          let minDiff = dropSnapTolerance;
          const check = (candidate: number) => {
            const d = Math.abs(val - candidate);
            if (d <= minDiff) {
              minDiff = d;
              closest = candidate;
            }
          };

          for (const m of currentMasks) {
            if (!isCut && m.id === excludeId) continue;
            check(m.startTime);
            check(m.endTime);
          }
          for (const c of currentCuts) {
            if (isCut && c.id === excludeId) continue;
            check(c.startTime);
            check(c.endTime);
          }
          for (const marker of markersRef.current) {
            check(marker.time);
          }
          return closest;
        };

        const snapRegionOnDrop = <
          T extends { id: string; startTime: number; endTime: number },
        >(
          target: T,
          dragType: RegionDragHandle | null,
          isCut: boolean,
          updateState: Dispatch<SetStateAction<T[]>>,
        ) => {
          let newStart = target.startTime;
          let newEnd = target.endTime;
          let snappedPoint: number | null = null;

          if (dragType === "start") {
            const match = findClosest(target.startTime, target.id, isCut);
            if (match !== null && match <= target.endTime) {
              newStart = match;
              snappedPoint = match;
            }
          } else if (dragType === "end" || dragType === "create") {
            const match = findClosest(target.endTime, target.id, isCut);
            if (match !== null && match >= target.startTime) {
              newEnd = match;
              snappedPoint = match;
            }
          } else if (dragType === "both") {
            const len = target.endTime - target.startTime;
            const matchStart = findClosest(target.startTime, target.id, isCut);
            const matchEnd = findClosest(target.endTime, target.id, isCut);
            const diffStart =
              matchStart !== null
                ? Math.abs(target.startTime - matchStart)
                : Infinity;
            const diffEnd =
              matchEnd !== null
                ? Math.abs(target.endTime - matchEnd)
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
            updateState((prev) =>
              prev.map((item) =>
                item.id === target.id
                  ? { ...item, startTime: newStart, endTime: newEnd }
                  : item,
              ),
            );
            lastScrubTimeRef.current = snappedPoint;
          }
        };

        if (draggingIdRef.current) {
          const target = currentMasks.find(
            (m) => m.id === draggingIdRef.current,
          );
          if (target) {
            snapRegionOnDrop(target, draggingTypeRef.current, false, setMasks);
          }
        } else if (draggingCutIdRef.current) {
          const target = currentCuts.find(
            (c) => c.id === draggingCutIdRef.current,
          );
          if (target) {
            snapRegionOnDrop(target, draggingCutTypeRef.current, true, setCuts);
          }
        }

        if (isScrubbingRef.current && lastScrubTimeRef.current !== undefined) {
          const match = findClosest(lastScrubTimeRef.current);
          if (match !== null) {
            lastScrubTimeRef.current = match;
          }
        }
      }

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

      // Remove collapsed regions
      const deleteThreshold = Math.max(1e-4, pxDuration * 4);

      if (draggingCutIdRef.current) {
        const draggedId = draggingCutIdRef.current;
        setCuts((prev) =>
          prev.filter(
            (c) =>
              c.id !== draggedId || c.endTime - c.startTime > deleteThreshold,
          ),
        );
      }
      if (draggingIdRef.current) {
        const draggedMaskId = draggingIdRef.current;
        setMasks((prev) =>
          prev.filter(
            (m) =>
              m.id !== draggedMaskId ||
              m.endTime - m.startTime > deleteThreshold,
          ),
        );
      }

      cutDragHandleOffsetRef.current = 0;
      maskDragHandleOffsetRef.current = 0;
      bothDragActiveSideRef.current = null;
      hasCutDragMovedRef.current = false;
      isScrubbingRef.current = false;
      rulerPanStartRef.current = null;
      draggingIdRef.current = null;
      setDraggingMaskId(null);
      draggingTypeRef.current = null;

      draggingCutIdRef.current = null;
      draggingCutTypeRef.current = null;
      setDragCursor();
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
      setDragCursor();
      if (autoScrollRaf) cancelAnimationFrame(autoScrollRaf);
      scrollContainer?.removeEventListener("scroll", handleScroll);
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
