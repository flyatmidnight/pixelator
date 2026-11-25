import {
  useRef,
  useCallback,
  PointerEvent as ReactPointerEvent,
  RefObject,
} from "react";
import type {
  BoundingBox,
  CropBox,
  Mask,
  MediaElement,
  Point,
  Rect,
  ResizeHandleType,
} from "@/utils/types";
import { useEditorStore } from "@/store/editorStore";
import {
  getMediaDimensions,
  getMediaCurrentTime,
  getMediaDuration,
  getMediaPaused,
} from "@/utils/media";
import { clampBoxPosition, calculateDrawingBox } from "@/utils/geometry";
import { openMaskSettings } from "@/hooks/useSettingsState";
import { getBoundingLimits } from "@/utils/dragBounds";
import { generateId } from "@/utils/libs";

interface UseMaskCanvasInteractionsProps {
  containerRef: RefObject<HTMLDivElement | null>;
  playerRef: RefObject<MediaElement | null>;
  videoRect: Rect | null;
  isVideo: boolean;
  cropBox: CropBox | null;
  setMasks: (fn: (prev: Mask[]) => Mask[]) => void;
  setSelectedMaskId: (id: string | null) => void;
  setDrawBox: (box: BoundingBox | null) => void;
  isCropLocked: boolean;
  toVideoSpace: (x: number, y: number) => Point;
  hitTest: (x: number, y: number) => Mask | null;
}

export function useMaskCanvasInteractions({
  containerRef,
  playerRef,
  videoRect,
  isVideo,
  cropBox,
  setMasks,
  setSelectedMaskId,
  setDrawBox,
  isCropLocked,
  toVideoSpace,
  hitTest,
}: UseMaskCanvasInteractionsProps) {
  // Mask dragging state
  const isDraggingRef = useRef(false);
  const dragIdRef = useRef<string | null>(null);
  const dragOffsetRef = useRef<Point>({ x: 0, y: 0 });

  // Mask resizing state
  const isResizingRef = useRef(false);
  const resizeIdRef = useRef<string | null>(null);
  const resizeTypeRef = useRef<ResizeHandleType | null>(null);

  // New mask drawing state
  const isDrawingRef = useRef(false);
  const startPosRef = useRef<Point>({ x: 0, y: 0 });

  const resetMaskInteraction = useCallback(() => {
    isDraggingRef.current = false;
    dragIdRef.current = null;
    isResizingRef.current = false;
    resizeIdRef.current = null;
    resizeTypeRef.current = null;
    isDrawingRef.current = false;
    setDrawBox(null);
  }, [setDrawBox]);

  const handleMaskMove = useCallback(
    (cx: number, cy: number): boolean => {
      const { isProcessing, globalLoadingState, selfHealingState } =
        useEditorStore.getState();
      if (isProcessing || globalLoadingState || selfHealingState) {
        resetMaskInteraction();
        return false;
      }

      // Drawing new mask
      if (isDrawingRef.current) {
        setDrawBox(calculateDrawingBox(startPosRef.current, { x: cx, y: cy }));
        return true;
      }

      // Mask Resizing
      if (
        isResizingRef.current &&
        resizeIdRef.current &&
        resizeTypeRef.current
      ) {
        const vid = toVideoSpace(cx, cy);
        const type = resizeTypeRef.current;
        const resizeId = resizeIdRef.current;

        setMasks((prev) =>
          prev.map((m) => {
            if (m.id !== resizeId) return m;
            let { x, y, width, height } = m;

            if (type.includes("l")) {
              const oldX = x;
              x = Math.min(vid.x, x + width - 10);
              width += oldX - x;
            }
            if (type.includes("r")) width = Math.max(10, vid.x - x);
            if (type.includes("t")) {
              const oldY = y;
              y = Math.min(vid.y, y + height - 10);
              height += oldY - y;
            }
            if (type.includes("b")) height = Math.max(10, vid.y - y);

            const bounds = getBoundingLimits(
              playerRef.current,
              isCropLocked,
              cropBox,
            );

            if (x < bounds.x) {
              width -= bounds.x - x;
              x = bounds.x;
            }
            if (y < bounds.y) {
              height -= bounds.y - y;
              y = bounds.y;
            }
            if (x + width > bounds.x + bounds.width) {
              width = bounds.x + bounds.width - x;
            }
            if (y + height > bounds.y + bounds.height) {
              height = bounds.y + bounds.height - y;
            }

            return {
              ...m,
              x: Math.round(x),
              y: Math.round(y),
              width: Math.round(width),
              height: Math.round(height),
            };
          }),
        );
        return true;
      }

      // Mask Dragging
      if (isDraggingRef.current && dragIdRef.current) {
        const vid = toVideoSpace(cx, cy);
        setMasks((prev) =>
          prev.map((m) => {
            if (m.id !== dragIdRef.current) return m;

            const bounds = getBoundingLimits(
              playerRef.current,
              isCropLocked,
              cropBox,
            );

            const clamped = clampBoxPosition(
              vid.x - dragOffsetRef.current.x,
              vid.y - dragOffsetRef.current.y,
              m.width,
              m.height,
              bounds,
            );

            return {
              ...m,
              x: clamped.x,
              y: clamped.y,
            };
          }),
        );
        return true;
      }

      return false;
    },
    [
      toVideoSpace,
      setDrawBox,
      setMasks,
      playerRef,
      isCropLocked,
      cropBox,
      resetMaskInteraction,
    ],
  );

  const handleMaskUp = useCallback(
    (cx: number, cy: number) => {
      const { isProcessing, globalLoadingState, selfHealingState } =
        useEditorStore.getState();
      if (isProcessing || globalLoadingState || selfHealingState) {
        resetMaskInteraction();
        return;
      }

      const media = playerRef.current;
      if (isDrawingRef.current && media && videoRect) {
        isDrawingRef.current = false;
        const bx = Math.min(cx, startPosRef.current.x);
        const by = Math.min(cy, startPosRef.current.y);
        const bw = Math.abs(cx - startPosRef.current.x);
        const bh = Math.abs(cy - startPosRef.current.y);

        if (bw > 10 && bh > 10) {
          const { width: mediaWidth, height: mediaHeight } =
            getMediaDimensions(media);
          const sx = mediaWidth / videoRect.width;
          const sy = mediaHeight / videoRect.height;
          const newMaskId = generateId();

          const createdMask = {
            id: newMaskId,
            x: Math.round(bx * sx),
            y: Math.round(by * sy),
            width: Math.round(bw * sx),
            height: Math.round(bh * sy),
            type: "pixelate" as const,
            color: undefined,
            radius: 0,
            pixelSize: 10,
            startTime: (() => {
              if (!isVideo) return 0;
              const ct = getMediaCurrentTime(media);
              const duration = getMediaDuration(media);
              const zoom = useEditorStore.getState().zoom || 1;
              const targetLength = Math.min(duration, (duration * 0.15) / zoom);
              let start = ct;
              const end = Math.min(duration, ct + targetLength);
              if (end - start < targetLength * 0.2) {
                start = Math.max(0, end - targetLength);
              }
              return start;
            })(),
            endTime: (() => {
              if (!isVideo) return 9999;
              const ct = getMediaCurrentTime(media);
              const duration = getMediaDuration(media);
              const zoom = useEditorStore.getState().zoom || 1;
              const targetLength = Math.min(duration, (duration * 0.15) / zoom);
              let start = ct;
              const end = Math.min(duration, ct + targetLength);
              if (end - start < targetLength * 0.2) {
                start = Math.max(0, end - targetLength);
              }
              return Math.min(duration, start + targetLength);
            })(),
          };
          setMasks((prev) => [...prev, createdMask]);
          setSelectedMaskId(newMaskId);
        }
        setDrawBox(null);
      }

      isDraggingRef.current = false;
      dragIdRef.current = null;
      isResizingRef.current = false;
      resizeIdRef.current = null;
      resizeTypeRef.current = null;
    },
    [
      playerRef,
      videoRect,
      isVideo,
      setMasks,
      setSelectedMaskId,
      setDrawBox,
      resetMaskInteraction,
    ],
  );

  const handleMouseDown = useCallback(
    (e: ReactPointerEvent, directMask?: Mask) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const {
        isProcessing,
        globalLoadingState,
        selfHealingState,
        needsTranscode,
      } = useEditorStore.getState();
      if (
        isProcessing ||
        globalLoadingState ||
        selfHealingState ||
        needsTranscode ||
        !isCropLocked ||
        !playerRef.current ||
        (isVideo && !getMediaPaused(playerRef.current)) ||
        !videoRect
      )
        return;

      e.stopPropagation();
      e.preventDefault();

      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const cx = e.clientX - rect.left - videoRect.left;
      const cy = e.clientY - rect.top - videoRect.top;

      const vidPos = toVideoSpace(cx, cy);

      if (isCropLocked && cropBox && !directMask) {
        if (
          vidPos.x < cropBox.x ||
          vidPos.x > cropBox.x + cropBox.width ||
          vidPos.y < cropBox.y ||
          vidPos.y > cropBox.y + cropBox.height
        ) {
          // Click is outside the locked crop area, ignore.
          return;
        }
      }

      const hit = directMask ?? hitTest(cx, cy);
      if (hit) {
        setSelectedMaskId(hit.id);
        const vid = toVideoSpace(cx, cy);
        dragOffsetRef.current = { x: vid.x - hit.x, y: vid.y - hit.y };
        isDraggingRef.current = true;
        dragIdRef.current = hit.id;
        openMaskSettings();
        return;
      } else {
        setSelectedMaskId(null);
      }

      startPosRef.current = { x: cx, y: cy };
      isDrawingRef.current = true;
      setDrawBox({ x: cx, y: cy, w: 0, h: 0 });
    },
    [
      isCropLocked,
      playerRef,
      isVideo,
      videoRect,
      containerRef,
      toVideoSpace,
      cropBox,
      hitTest,
      setSelectedMaskId,
      setDrawBox,
    ],
  );

  const handleResizeStart = useCallback(
    (e: ReactPointerEvent, maskId: string, type: ResizeHandleType) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const {
        isProcessing,
        globalLoadingState,
        selfHealingState,
        needsTranscode,
      } = useEditorStore.getState();
      if (
        isProcessing ||
        globalLoadingState ||
        selfHealingState ||
        needsTranscode
      )
        return;
      e.stopPropagation();
      e.preventDefault();
      setSelectedMaskId(maskId);
      isResizingRef.current = true;
      resizeIdRef.current = maskId;
      resizeTypeRef.current = type;
      openMaskSettings();
    },
    [setSelectedMaskId],
  );

  return {
    isDraggingRef,
    isResizingRef,
    isDrawingRef,
    resetMaskInteraction,
    handleMaskMove,
    handleMaskUp,
    handleMouseDown,
    handleResizeStart,
  };
}
