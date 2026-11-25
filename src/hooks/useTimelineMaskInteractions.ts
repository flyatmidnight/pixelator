import {
  useRef,
  useState,
  useCallback,
  PointerEvent as ReactPointerEvent,
  RefObject,
  MutableRefObject,
} from "react";
import { useEditorStore } from "@/store/editorStore";
import type {
  Mask,
  RegionDragHandle,
  TimelineContainerRect,
} from "@/utils/types";
import {
  calculateTimeFromPosition,
  updateRegionTimeBounds,
  setDragCursor,
} from "@/utils/timeline";
import {
  calculateSnappedRegion,
  ClosestSnapFinder,
} from "@/utils/timelineSnap";
import { TrackedMediaElement } from "@/utils/media";

export interface UseTimelineMaskInteractionsProps {
  containerRef: RefObject<HTMLDivElement | null>;
  cachedContainerRectRef: MutableRefObject<DOMRect | null>;
  playerRef: MutableRefObject<HTMLVideoElement | HTMLImageElement | null>;
  duration: number;
  setMasks: (val: Mask[] | ((prev: Mask[]) => Mask[])) => void;
  seekVideo: (time: number, isDrag?: boolean) => void;
  lastScrubTimeRef: MutableRefObject<number | undefined>;
  isDraggingRef: MutableRefObject<boolean>;
  bothDragActiveSideRef: MutableRefObject<"start" | "end" | null>;
  dragInitialXRef: MutableRefObject<number>;
}

export function useTimelineMaskInteractions({
  containerRef,
  cachedContainerRectRef,
  playerRef,
  duration,
  setMasks,
  seekVideo,
  lastScrubTimeRef,
  isDraggingRef,
  bothDragActiveSideRef,
  dragInitialXRef,
}: UseTimelineMaskInteractionsProps) {
  const draggingIdRef = useRef<string | null>(null);
  const [draggingMaskId, setDraggingMaskId] = useState<string | null>(null);
  const draggingTypeRef = useRef<RegionDragHandle | null>(null);
  const dragStartOffsetRef = useRef<number>(0);
  const maskDragHandleOffsetRef = useRef<number>(0);
  const hasMaskDragMovedRef = useRef<boolean>(false);

  const startDrag = useCallback(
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
      draggingIdRef.current = id;
      setDraggingMaskId(id);
      draggingTypeRef.current = type;
      dragStartOffsetRef.current = e.clientX;
      dragInitialXRef.current = e.clientX;
      hasMaskDragMovedRef.current = false;
      setDragCursor(type === "both" ? "grabbing" : "col-resize");

      const video =
        playerRef.current instanceof HTMLVideoElement
          ? (playerRef.current as TrackedMediaElement)
          : null;
      if (video) {
        video.__isTimelineDragging = true;
      }

      if (containerRef.current && duration > 0) {
        const rect =
          cachedContainerRectRef.current ||
          containerRef.current.getBoundingClientRect();
        const timeAtCursor = calculateTimeFromPosition(
          e.clientX,
          rect,
          duration,
        );
        const masks = useEditorStore.getState().masks;
        const mask = masks.find((m) => m.id === id);
        if (mask) {
          if (type === "start") {
            maskDragHandleOffsetRef.current = mask.startTime - timeAtCursor;
            lastScrubTimeRef.current = mask.startTime;
            seekVideo(mask.startTime, true);
          } else if (type === "end") {
            maskDragHandleOffsetRef.current = mask.endTime - timeAtCursor;
            lastScrubTimeRef.current = mask.endTime;
            seekVideo(mask.endTime, true);
          } else {
            maskDragHandleOffsetRef.current = 0;
            bothDragActiveSideRef.current = null;
            lastScrubTimeRef.current = mask.startTime;
            seekVideo(mask.startTime, true);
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

  const handleMaskMouseMove = useCallback(
    (e: PointerEvent, rect: TimelineContainerRect, scrollDelta = 0) => {
      if (!draggingIdRef.current || !draggingTypeRef.current) return false;

      const isHandleDrag =
        draggingTypeRef.current === "start" ||
        draggingTypeRef.current === "end";
      const totalDx = Math.abs(e.clientX - dragInitialXRef.current);
      if (!hasMaskDragMovedRef.current) {
        if (totalDx < (isHandleDrag ? 1 : 4) && Math.abs(scrollDelta) < 1)
          return true;
        hasMaskDragMovedRef.current = true;
        const video =
          playerRef.current instanceof HTMLVideoElement
            ? (playerRef.current as TrackedMediaElement)
            : null;
        if (video && !video.paused) {
          video.__wasPlayingPriorToSeek = true;
          video.pause();
        }
      }

      const mouseDelta = e.clientX - dragStartOffsetRef.current;
      const effectiveDeltaPx = mouseDelta + scrollDelta;
      const dt = (effectiveDeltaPx / rect.width) * duration;

      if (Math.abs(mouseDelta) >= 1 || Math.abs(scrollDelta) >= 0.5) {
        dragStartOffsetRef.current = e.clientX;
        if (draggingTypeRef.current === "both") {
          const currentDx = e.clientX - dragInitialXRef.current;
          if (effectiveDeltaPx < 0 || currentDx < 0) {
            bothDragActiveSideRef.current = "start";
          } else if (effectiveDeltaPx > 0 || currentDx > 0) {
            bothDragActiveSideRef.current = "end";
          }
        }

        const rawTime = calculateTimeFromPosition(e.clientX, rect, duration, 0);
        const effectiveTime = isHandleDrag
          ? rawTime + maskDragHandleOffsetRef.current
          : rawTime;

        const currentMasks = useEditorStore.getState().masks;
        const targetMask = currentMasks.find(
          (m) => m.id === draggingIdRef.current,
        );
        if (targetMask && draggingTypeRef.current) {
          const bounds = updateRegionTimeBounds({
            startTime: targetMask.startTime,
            endTime: targetMask.endTime,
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

          const newStart = bounds.startTime;
          const newEnd = bounds.endTime;
          setMasks((prev) =>
            prev.map((m) =>
              m.id === targetMask.id
                ? { ...m, startTime: newStart, endTime: newEnd }
                : m,
            ),
          );
        }
      }
      return true;
    },
    [
      dragInitialXRef,
      playerRef,
      duration,
      bothDragActiveSideRef,
      setMasks,
      lastScrubTimeRef,
      seekVideo,
    ],
  );

  const handleMaskDropSnap = useCallback(
    (currentMasks: Mask[], findClosest: ClosestSnapFinder) => {
      if (!draggingIdRef.current || !hasMaskDragMovedRef.current) return;
      const target = currentMasks.find((m) => m.id === draggingIdRef.current);
      if (target) {
        if (target.endTime - target.startTime <= 1e-4) return;
        const { newStart, newEnd, snappedPoint } = calculateSnappedRegion(
          target,
          draggingTypeRef.current,
          false,
          findClosest,
        );
        if (snappedPoint !== null) {
          setMasks((prev) =>
            prev.map((item) =>
              item.id === target.id
                ? { ...item, startTime: newStart, endTime: newEnd }
                : item,
            ),
          );
          lastScrubTimeRef.current = snappedPoint;
        }
      }
    },
    [setMasks, lastScrubTimeRef],
  );

  const cleanupCollapsedMasks = useCallback(
    (deleteThreshold: number) => {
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
    },
    [setMasks],
  );

  const resetMaskDrag = useCallback(() => {
    maskDragHandleOffsetRef.current = 0;
    hasMaskDragMovedRef.current = false;
    draggingIdRef.current = null;
    setDraggingMaskId(null);
    draggingTypeRef.current = null;
  }, []);

  return {
    draggingIdRef,
    draggingMaskId,
    draggingTypeRef,
    hasMaskDragMovedRef,
    startDrag,
    handleMaskMouseMove,
    handleMaskDropSnap,
    cleanupCollapsedMasks,
    resetMaskDrag,
  };
}
