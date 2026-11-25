import {
  useRef,
  useCallback,
  PointerEvent as ReactPointerEvent,
  RefObject,
  MutableRefObject,
} from "react";
import { useEditorStore } from "@/store/editorStore";
import type {
  Cut,
  RegionDragHandle,
  TimelineContainerRect,
} from "@/utils/types";
import { calculateTimeFromPosition, setDragCursor } from "@/utils/timeline";
import { generateId } from "@/utils/libs";
import type { ClosestSnapFinder } from "@/utils/timelineSnap";
import {
  calculateActiveCutBounds,
  getCutDragScrubTime,
  resolveCutDropBounds,
} from "@/utils/timelineCutHelpers";
import { TrackedMediaElement } from "@/utils/media";

interface UseTimelineCutInteractionsProps {
  containerRef: RefObject<HTMLDivElement | null>;
  cachedContainerRectRef: MutableRefObject<DOMRect | null>;
  playerRef: MutableRefObject<HTMLVideoElement | HTMLImageElement | null>;
  duration: number;
  setCuts: (val: Cut[] | ((prev: Cut[]) => Cut[])) => void;
  seekVideo: (time: number, isDrag?: boolean) => void;
  lastScrubTimeRef: MutableRefObject<number | undefined>;
  isDraggingRef: MutableRefObject<boolean>;
  bothDragActiveSideRef: MutableRefObject<"start" | "end" | null>;
  dragInitialXRef: MutableRefObject<number>;
}

export function useTimelineCutInteractions({
  containerRef,
  cachedContainerRectRef,
  playerRef,
  duration,
  setCuts,
  seekVideo,
  lastScrubTimeRef,
  isDraggingRef,
  bothDragActiveSideRef,
  dragInitialXRef,
}: UseTimelineCutInteractionsProps) {
  const draggingCutIdRef = useRef<string | null>(null);
  const draggingCutTypeRef = useRef<RegionDragHandle | null>(null);
  const cutDragStartOffsetRef = useRef<number>(0);
  const cutDragHandleOffsetRef = useRef<number>(0);
  const cutCreationAnchorRef = useRef<number>(0);
  const cutCreateInitialXRef = useRef<number>(0);
  const hasCutDragMovedRef = useRef<boolean>(false);
  const pendingCutCreateRef = useRef<{
    clientX: number;
    clientY: number;
    startTime: number;
    pointerType: string;
  } | null>(null);

  const startCutDrag = useCallback(
    (
      e: ReactPointerEvent<HTMLDivElement>,
      id: string,
      type: RegionDragHandle,
    ) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.stopPropagation();
      if (containerRef.current) {
        cachedContainerRectRef.current =
          containerRef.current.getBoundingClientRect();
      }
      isDraggingRef.current = true;
      draggingCutIdRef.current = id;
      draggingCutTypeRef.current = type;
      cutDragStartOffsetRef.current = e.clientX;
      dragInitialXRef.current = e.clientX;
      hasCutDragMovedRef.current = false;
      setDragCursor(type === "both" ? "grabbing" : "col-resize");

      const video =
        playerRef.current instanceof HTMLVideoElement
          ? (playerRef.current as TrackedMediaElement)
          : null;
      if (video) {
        video.__isTimelineDragging = true;
        video.__draggingCutId = id;
      }

      if (containerRef.current && duration > 0) {
        const rect =
          cachedContainerRectRef.current ||
          containerRef.current.getBoundingClientRect();
        const timeAtCursor = calculateTimeFromPosition(
          e.clientX,
          rect,
          duration,
          0,
        );
        const cuts = useEditorStore.getState().cuts;
        const cut = cuts.find((c) => c.id === id);
        if (cut) {
          if (type === "start" || type === "end") {
            const edgeTime = type === "start" ? cut.startTime : cut.endTime;
            cutDragHandleOffsetRef.current = edgeTime - timeAtCursor;
            lastScrubTimeRef.current = edgeTime;
            seekVideo(edgeTime, true);
          } else {
            cutDragHandleOffsetRef.current = 0;
            bothDragActiveSideRef.current = null;
          }
        }
      }
    },
    [
      containerRef,
      cachedContainerRectRef,
      isDraggingRef,
      dragInitialXRef,
      playerRef,
      duration,
      lastScrubTimeRef,
      seekVideo,
      bothDragActiveSideRef,
    ],
  );

  const handleCutsTrackMouseDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (!containerRef.current || !playerRef.current || duration <= 0) return;

      cachedContainerRectRef.current =
        containerRef.current.getBoundingClientRect();
      const rect = cachedContainerRectRef.current;
      const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
      const startTime = (x / rect.width) * duration;

      const existingCuts = useEditorStore.getState().cuts;
      const insideExistingCut = existingCuts.some(
        (c) => startTime > c.startTime && startTime < c.endTime,
      );
      if (insideExistingCut) return;

      lastScrubTimeRef.current = startTime;
      seekVideo(startTime);

      pendingCutCreateRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        startTime,
        pointerType: e.pointerType,
      };
    },
    [
      containerRef,
      playerRef,
      duration,
      cachedContainerRectRef,
      lastScrubTimeRef,
      seekVideo,
    ],
  );

  const handleCutCreationDrag = useCallback(
    (e: PointerEvent) => {
      if (!pendingCutCreateRef.current) return;
      if (e.buttons === 0 && e.pointerType === "mouse") {
        pendingCutCreateRef.current = null;
        return;
      }
      const dx = e.clientX - pendingCutCreateRef.current.clientX;
      const dy = e.clientY - pendingCutCreateRef.current.clientY;
      const isTouch = pendingCutCreateRef.current.pointerType === "touch";

      if (isTouch && Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
        pendingCutCreateRef.current = null;
        return;
      }

      const dragThreshold = isTouch ? 8 : 3;
      if (
        Math.abs(dx) >= dragThreshold &&
        (!isTouch || Math.abs(dx) > Math.abs(dy))
      ) {
        const initialStartTime = pendingCutCreateRef.current.startTime;
        const initialX = pendingCutCreateRef.current.clientX;
        pendingCutCreateRef.current = null;

        const newCutId = generateId();
        setCuts((prev) => [
          ...prev,
          {
            id: newCutId,
            startTime: initialStartTime,
            endTime: initialStartTime,
          },
        ]);

        const activeVideo =
          playerRef.current instanceof HTMLVideoElement
            ? (playerRef.current as TrackedMediaElement)
            : null;
        if (activeVideo) {
          activeVideo.__isTimelineDragging = true;
          activeVideo.__draggingCutId = newCutId;
        }

        draggingCutIdRef.current = newCutId;
        draggingCutTypeRef.current = "create";
        cutCreationAnchorRef.current = initialStartTime;
        cutCreateInitialXRef.current = initialX;
        cutDragStartOffsetRef.current = initialX;
        hasCutDragMovedRef.current = true;
        lastScrubTimeRef.current = initialStartTime;
        seekVideo(initialStartTime, true);
      }
    },
    [setCuts, lastScrubTimeRef, seekVideo, playerRef],
  );

  const handleCutMouseMove = useCallback(
    (e: PointerEvent, rect: TimelineContainerRect, scrollDelta = 0) => {
      if (!draggingCutIdRef.current || !draggingCutTypeRef.current)
        return false;

      const isHandleDrag =
        draggingCutTypeRef.current === "start" ||
        draggingCutTypeRef.current === "end";
      const totalDx = Math.abs(e.clientX - dragInitialXRef.current);
      if (!hasCutDragMovedRef.current) {
        if (totalDx < (isHandleDrag ? 1 : 4) && Math.abs(scrollDelta) < 1)
          return true;
        hasCutDragMovedRef.current = true;
        const video =
          playerRef.current instanceof HTMLVideoElement
            ? (playerRef.current as TrackedMediaElement)
            : null;
        if (video && !video.paused) {
          video.__wasPlayingPriorToSeek = true;
          video.pause();
        }
      }

      const mouseDelta = e.clientX - cutDragStartOffsetRef.current;
      const effectiveDeltaPx = mouseDelta + scrollDelta;
      const dt = (effectiveDeltaPx / rect.width) * duration;
      if (Math.abs(mouseDelta) < 1 && Math.abs(scrollDelta) < 0.5) return true;

      cutDragStartOffsetRef.current = e.clientX;
      if (draggingCutTypeRef.current === "both") {
        const currentDx = e.clientX - dragInitialXRef.current;
        if (effectiveDeltaPx < 0 || currentDx < 0) {
          bothDragActiveSideRef.current = "start";
        } else if (effectiveDeltaPx > 0 || currentDx > 0) {
          bothDragActiveSideRef.current = "end";
        }
      }

      const currentCuts = useEditorStore.getState().cuts;
      const targetCut = currentCuts.find(
        (c) => c.id === draggingCutIdRef.current,
      );
      if (!targetCut) return true;

      const rawTime = calculateTimeFromPosition(e.clientX, rect, duration, 0);
      const effectiveTime = isHandleDrag
        ? rawTime + cutDragHandleOffsetRef.current
        : rawTime;

      const bounds = calculateActiveCutBounds({
        dragType: draggingCutTypeRef.current,
        currentCuts,
        targetCut,
        anchor: cutCreationAnchorRef.current,
        effectiveTime,
        duration,
        dt,
        leadingSide: bothDragActiveSideRef.current,
      });

      if (
        bounds.newDragType &&
        bounds.newDragType !== draggingCutTypeRef.current
      ) {
        draggingCutTypeRef.current = bounds.newDragType;
      }

      const scrubTime = getCutDragScrubTime({
        dragType: draggingCutTypeRef.current,
        bounds,
        effectiveTime,
        creationAnchor: cutCreationAnchorRef.current,
        duration,
        leadingSide: bothDragActiveSideRef.current,
      });
      lastScrubTimeRef.current = scrubTime;
      seekVideo(scrubTime, true);

      const newStart = bounds.startTime;
      const newEnd = bounds.endTime;
      setCuts((prev) =>
        prev.map((c) =>
          c.id === targetCut.id
            ? { ...c, startTime: newStart, endTime: newEnd }
            : c,
        ),
      );

      if (
        draggingCutTypeRef.current === "create" &&
        !hasCutDragMovedRef.current &&
        Math.abs(e.clientX - cutCreateInitialXRef.current) > 3
      ) {
        hasCutDragMovedRef.current = true;
      }
      return true;
    },
    [
      dragInitialXRef,
      playerRef,
      duration,
      bothDragActiveSideRef,
      setCuts,
      lastScrubTimeRef,
      seekVideo,
    ],
  );

  const handleCutDropSnap = useCallback(
    (currentCuts: Cut[], findClosest: ClosestSnapFinder) => {
      if (!draggingCutIdRef.current || !hasCutDragMovedRef.current) return;
      const target = currentCuts.find((c) => c.id === draggingCutIdRef.current);
      if (target) {
        const { newStart, newEnd, scrubTime } = resolveCutDropBounds(
          target,
          draggingCutTypeRef.current,
          duration,
          findClosest,
          currentCuts,
          bothDragActiveSideRef.current,
          cutCreationAnchorRef.current,
        );
        setCuts((prev) =>
          prev.map((item) =>
            item.id === target.id
              ? { ...item, startTime: newStart, endTime: newEnd }
              : item,
          ),
        );
        if (scrubTime !== undefined) {
          lastScrubTimeRef.current = scrubTime;
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [duration, setCuts, lastScrubTimeRef, bothDragActiveSideRef],
  );

  const cleanupCollapsedCuts = useCallback(
    (deleteThreshold: number) => {
      if (draggingCutIdRef.current && hasCutDragMovedRef.current) {
        const draggedId = draggingCutIdRef.current;
        setCuts((prev) =>
          prev.filter(
            (c) =>
              c.id !== draggedId || c.endTime - c.startTime > deleteThreshold,
          ),
        );
      }
    },
    [setCuts],
  );

  const resetCutDrag = useCallback(() => {
    pendingCutCreateRef.current = null;
    cutDragHandleOffsetRef.current = 0;
    hasCutDragMovedRef.current = false;
    draggingCutIdRef.current = null;
    draggingCutTypeRef.current = null;
  }, []);

  return {
    draggingCutIdRef,
    draggingCutTypeRef,
    hasCutDragMovedRef,
    pendingCutCreateRef,
    startCutDrag,
    handleCutsTrackMouseDown,
    handleCutCreationDrag,
    handleCutMouseMove,
    handleCutDropSnap,
    cleanupCollapsedCuts,
    resetCutDrag,
  };
}
