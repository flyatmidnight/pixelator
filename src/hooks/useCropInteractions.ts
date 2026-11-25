import {
  useRef,
  useCallback,
  PointerEvent as ReactPointerEvent,
  RefObject,
} from "react";
import type {
  CropBox,
  MediaElement,
  Point,
  Rect,
  ResizeHandleType,
} from "@/utils/types";
import { useEditorStore } from "@/store/editorStore";
import { getMediaDimensions } from "@/utils/media";
import { clampBoxPosition, parseAspectRatioValue } from "@/utils/geometry";
import { matchPresetAspectRatio } from "@/utils/dragBounds";

export interface UseCropInteractionsProps {
  containerRef: RefObject<HTMLDivElement | null>;
  playerRef: RefObject<MediaElement | null>;
  videoRect: Rect | null;
  cropBox: CropBox | null;
  setCropBox: (fn: (prev: CropBox | null) => CropBox | null) => void;
  aspectRatio: string;
  setAspectRatio: (ar: string) => void;
  isCropLocked: boolean;
  toVideoSpace: (x: number, y: number) => Point;
}

export function useCropInteractions({
  containerRef,
  playerRef,
  videoRect,
  cropBox,
  setCropBox,
  aspectRatio,
  setAspectRatio,
  isCropLocked,
  toVideoSpace,
}: UseCropInteractionsProps) {
  const isCropDraggingRef = useRef(false);
  const cropDragOffsetRef = useRef<Point>({ x: 0, y: 0 });
  const isCropResizingRef = useRef(false);
  const cropResizeTypeRef = useRef<ResizeHandleType | null>(null);

  const resetCropInteraction = useCallback(() => {
    isCropDraggingRef.current = false;
    isCropResizingRef.current = false;
    cropResizeTypeRef.current = null;
  }, []);

  const handleCropMove = useCallback(
    (cx: number, cy: number): boolean => {
      if (isCropResizingRef.current && cropResizeTypeRef.current) {
        const vid = toVideoSpace(cx, cy);
        const type = cropResizeTypeRef.current;
        setCropBox((prev) => {
          const { width: limitW, height: limitH } = getMediaDimensions(
            playerRef.current,
          );
          const current = prev ?? { x: 0, y: 0, width: limitW, height: limitH };
          let { x, y, width, height } = current;

          if (type.includes("l")) {
            const oldX = x;
            x = Math.min(vid.x, x + width - 20);
            width += oldX - x;
          }
          if (type.includes("r")) width = Math.max(20, vid.x - x);
          if (type.includes("t")) {
            const oldY = y;
            y = Math.min(vid.y, y + height - 20);
            height += oldY - y;
          }
          if (type.includes("b")) height = Math.max(20, vid.y - y);

          if (aspectRatio !== "Original" && aspectRatio !== "Custom") {
            const isEdgeHandle = ["t", "b", "l", "r"].includes(type);
            if (!isEdgeHandle) {
              const ratio = parseAspectRatioValue(aspectRatio, 0);
              if (ratio > 0) {
                if (type.includes("l") || type.includes("r")) {
                  height = width / ratio;
                } else {
                  width = height * ratio;
                }
              }
            }
          }

          if (x < 0) {
            width += x;
            x = 0;
          }
          if (y < 0) {
            height += y;
            y = 0;
          }
          if (x + width > limitW) width = limitW - x;
          if (y + height > limitH) height = limitH - y;

          return {
            x: Math.round(x),
            y: Math.round(y),
            width: Math.round(width),
            height: Math.round(height),
          };
        });
        return true;
      }

      if (isCropDraggingRef.current) {
        const vid = toVideoSpace(cx, cy);
        setCropBox((prev) => {
          const { width: limitW, height: limitH } = getMediaDimensions(
            playerRef.current,
          );
          const current = prev ?? { x: 0, y: 0, width: limitW, height: limitH };

          const clamped = clampBoxPosition(
            vid.x - cropDragOffsetRef.current.x,
            vid.y - cropDragOffsetRef.current.y,
            current.width,
            current.height,
            { x: 0, y: 0, width: limitW, height: limitH },
          );

          return { ...current, x: clamped.x, y: clamped.y };
        });
        return true;
      }

      return false;
    },
    [toVideoSpace, setCropBox, aspectRatio, playerRef],
  );

  const handleCropUp = useCallback(() => {
    if (isCropResizingRef.current) {
      const currentBox = useEditorStore.getState().cropBox;
      if (currentBox) {
        const { width: mw, height: mh } = playerRef.current
          ? getMediaDimensions(playerRef.current)
          : { width: 0, height: 0 };
        const matched = matchPresetAspectRatio(currentBox, mw, mh);
        if (useEditorStore.getState().aspectRatio !== matched) {
          setAspectRatio(matched);
        }
      }
    }
    resetCropInteraction();
  }, [playerRef, setAspectRatio, resetCropInteraction]);

  const handleCropResizeStart = useCallback(
    (e: ReactPointerEvent, type: ResizeHandleType) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.stopPropagation();
      e.preventDefault();
      isCropResizingRef.current = true;
      cropResizeTypeRef.current = type;

      const currentBox = useEditorStore.getState().cropBox;
      if (!currentBox && playerRef.current) {
        const { width: mw, height: mh } = getMediaDimensions(playerRef.current);
        if (mw > 0 && mh > 0) {
          setCropBox(() => ({ x: 0, y: 0, width: mw, height: mh }));
        }
      }

      const isEdgeHandle = ["t", "b", "l", "r"].includes(type);
      if (aspectRatio === "Original" || isEdgeHandle) {
        setAspectRatio("Custom");
      }
    },
    [aspectRatio, setAspectRatio, playerRef, setCropBox],
  );

  const handleCropMouseDown = useCallback(
    (e: ReactPointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (isCropLocked || !playerRef.current || !videoRect) return;
      e.stopPropagation();
      e.preventDefault();

      const { width: mw, height: mh } = getMediaDimensions(playerRef.current);
      const currentBox = cropBox ?? { x: 0, y: 0, width: mw, height: mh };
      if (!cropBox && mw > 0 && mh > 0) {
        setCropBox(() => currentBox);
      }

      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const cx = e.clientX - rect.left - videoRect.left;
      const cy = e.clientY - rect.top - videoRect.top;

      const vidPos = toVideoSpace(cx, cy);
      cropDragOffsetRef.current = {
        x: vidPos.x - currentBox.x,
        y: vidPos.y - currentBox.y,
      };
      isCropDraggingRef.current = true;
    },
    [
      isCropLocked,
      playerRef,
      videoRect,
      cropBox,
      containerRef,
      toVideoSpace,
      setCropBox,
    ],
  );

  return {
    isCropDraggingRef,
    isCropResizingRef,
    resetCropInteraction,
    handleCropMove,
    handleCropUp,
    handleCropResizeStart,
    handleCropMouseDown,
  };
}
