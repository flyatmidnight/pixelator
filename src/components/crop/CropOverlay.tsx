import { memo } from "react";
import { useEditorStore } from "@/store/editorStore";
import { ResizeHandles } from "./ResizeHandles";
import { getMediaDimensions } from "@/utils/media";
import { isFullFrameCrop } from "@/utils/geometry";
import { CropOverlayProps } from "@/utils/types";

export const CropOverlay = memo(function CropOverlay({
  cropBox,
  playerRef,
  isCropLocked,
  isPaused,
  isFullscreen,
  handleCropMouseDown,
  handleCropResizeStart,
}: CropOverlayProps) {
  const isProcessing = useEditorStore((s) => s.isProcessing);
  const { width: w, height: h } = getMediaDimensions(playerRef.current);
  if (!w || !h) return null;

  const isViewingMode = Boolean(isCropLocked || isFullscreen);
  const effectiveCropBox =
    cropBox ?? (isViewingMode ? null : { x: 0, y: 0, width: w, height: h });
  if (!effectiveCropBox) return null;

  const isFullFrame = isFullFrameCrop(effectiveCropBox, w, h);

  if (isViewingMode && isFullFrame) return null;
  if (
    !effectiveCropBox.width ||
    !effectiveCropBox.height ||
    effectiveCropBox.width <= 2 ||
    effectiveCropBox.height <= 2
  ) {
    return null;
  }

  const leftPct = (effectiveCropBox.x / w) * 100;
  const topPct = (effectiveCropBox.y / h) * 100;
  const widthPct = (effectiveCropBox.width / w) * 100;
  const heightPct = (effectiveCropBox.height / h) * 100;

  const interactive = !isViewingMode && isPaused && !isProcessing;
  const shadowClass = isFullFrame
    ? ""
    : isViewingMode
      ? "shadow-[0_0_0_9999px_rgba(0,0,0,1)]"
      : "shadow-[0_0_0_9999px_rgba(0,0,0,0.6)]";

  return (
    <div
      className={`absolute z-[40] border ${
        isViewingMode ? "border-transparent" : "border-blue-500"
      } ${shadowClass} ${interactive ? "cursor-move" : ""}`}
      style={{
        left: `${leftPct}%`,
        top: `${topPct}%`,
        width: `${widthPct}%`,
        height: `${heightPct}%`,
        pointerEvents: interactive ? "auto" : "none",
      }}
      onPointerDown={handleCropMouseDown}
    >
      {interactive && (
        <ResizeHandles color="blue" onResizeStart={handleCropResizeStart} />
      )}
    </div>
  );
});
