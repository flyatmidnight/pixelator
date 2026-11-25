import { useEffect, useLayoutEffect, useRef } from "react";
import type {
  UseDragInteractionsProps,
  UseDragInteractionsResult,
} from "@/utils/types";
import { getInteractionBounds } from "@/utils/dragBounds";
import { useCropInteractions } from "@/hooks/useCropInteractions";
import { useMaskCanvasInteractions } from "@/hooks/useMaskCanvasInteractions";

export function useDragInteractions({
  containerRef,
  playerRef,
  videoRect,
  isVideo,
  cropBox,
  setCropBox,
  aspectRatio,
  setAspectRatio,
  setMasks,
  setSelectedMaskId,
  setDrawBox,
  isCropLocked,
  toVideoSpace,
  hitTest,
}: UseDragInteractionsProps): UseDragInteractionsResult {
  const {
    resetCropInteraction,
    handleCropMove,
    handleCropUp,
    handleCropResizeStart,
    handleCropMouseDown,
  } = useCropInteractions({
    containerRef,
    playerRef,
    videoRect,
    cropBox,
    setCropBox,
    aspectRatio,
    setAspectRatio,
    isCropLocked,
    toVideoSpace,
  });

  const {
    resetMaskInteraction,
    handleMaskMove,
    handleMaskUp,
    handleMouseDown,
    handleResizeStart,
  } = useMaskCanvasInteractions({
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
  });

  const cropBoxRef = useRef(cropBox);
  useLayoutEffect(() => {
    cropBoxRef.current = cropBox;
  }, [cropBox]);
  const isCropLockedRef = useRef(isCropLocked);
  useLayoutEffect(() => {
    isCropLockedRef.current = isCropLocked;
  }, [isCropLocked]);
  const videoRectRef = useRef(videoRect);
  useLayoutEffect(() => {
    videoRectRef.current = videoRect;
  }, [videoRect]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.buttons === 0 && e.pointerType === "mouse") {
        resetCropInteraction();
        resetMaskInteraction();
        return;
      }

      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const media = playerRef.current;
      const vRect = videoRectRef.current;

      const { minX, maxX, minY, maxY } = getInteractionBounds(
        vRect,
        cropBoxRef.current,
        isCropLockedRef.current,
        media,
      );

      const cx = Math.max(
        minX,
        Math.min(e.clientX - rect.left - (vRect ? vRect.left : 0), maxX),
      );
      const cy = Math.max(
        minY,
        Math.min(e.clientY - rect.top - (vRect ? vRect.top : 0), maxY),
      );

      const handledByCrop = handleCropMove(cx, cy);
      if (handledByCrop) return;

      handleMaskMove(cx, cy);
    };

    const onUp = (e: PointerEvent) => {
      const container = containerRef.current;
      const vRect = videoRectRef.current;
      if (container && vRect && playerRef.current) {
        const rect = container.getBoundingClientRect();
        const { minX, maxX, minY, maxY } = getInteractionBounds(
          vRect,
          cropBoxRef.current,
          isCropLockedRef.current,
          playerRef.current,
        );

        const cx = Math.max(
          minX,
          Math.min(e.clientX - rect.left - vRect.left, maxX),
        );
        const cy = Math.max(
          minY,
          Math.min(e.clientY - rect.top - vRect.top, maxY),
        );

        handleMaskUp(cx, cy);
      } else {
        resetMaskInteraction();
      }

      handleCropUp();
    };

    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onUp);
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onUp);
    };
  }, [
    containerRef,
    playerRef,
    handleCropMove,
    handleCropUp,
    resetCropInteraction,
    handleMaskMove,
    handleMaskUp,
    resetMaskInteraction,
  ]);

  return {
    handleMouseDown,
    handleResizeStart,
    handleCropResizeStart,
    handleCropMouseDown,
  };
}
