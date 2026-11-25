import { useEffect } from "react";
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

      const { minX, maxX, minY, maxY } = getInteractionBounds(
        videoRect,
        cropBox,
        isCropLocked,
        media,
      );

      const cx = Math.max(
        minX,
        Math.min(
          e.clientX - rect.left - (videoRect ? videoRect.left : 0),
          maxX,
        ),
      );
      const cy = Math.max(
        minY,
        Math.min(e.clientY - rect.top - (videoRect ? videoRect.top : 0), maxY),
      );

      const handledByCrop = handleCropMove(cx, cy);
      if (handledByCrop) return;

      handleMaskMove(cx, cy);
    };

    const onUp = (e: PointerEvent) => {
      const container = containerRef.current;
      if (container && videoRect && playerRef.current) {
        const rect = container.getBoundingClientRect();
        const { minX, maxX, minY, maxY } = getInteractionBounds(
          videoRect,
          cropBox,
          isCropLocked,
          playerRef.current,
        );

        const cx = Math.max(
          minX,
          Math.min(e.clientX - rect.left - videoRect.left, maxX),
        );
        const cy = Math.max(
          minY,
          Math.min(e.clientY - rect.top - videoRect.top, maxY),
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
    videoRect,
    cropBox,
    isCropLocked,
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
