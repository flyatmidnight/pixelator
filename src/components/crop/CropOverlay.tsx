import { FC } from "react";
import { ResizeHandles } from "./ResizeHandles";
import { getMediaWidth, getMediaHeight } from "@/utils/media";
import { CropOverlayProps } from "@/utils/types";

export const CropOverlay: FC<CropOverlayProps> = ({
  cropBox,
  playerRef,
  isCropLocked,
  isPaused,
  handleCropMouseDown,
  handleCropResizeStart,
}) => {
  if (!cropBox) return null;

  const getMediaSize = () => ({
    w: getMediaWidth(playerRef.current),
    h: getMediaHeight(playerRef.current),
  });

  const { w, h } = getMediaSize();

  const leftPct = (cropBox.x / w) * 100;
  const topPct = (cropBox.y / h) * 100;
  const widthPct = (cropBox.width / w) * 100;
  const heightPct = (cropBox.height / h) * 100;

  const interactive = !isCropLocked && isPaused;

  return (
    <div
      className={`absolute z-[40] border ${
        isCropLocked
          ? "border-transparent shadow-[0_0_0_9999px_rgba(0,0,0,0.95)]"
          : "border-blue-500 shadow-[0_0_0_9999px_rgba(0,0,0,0.6)]"
      } ${interactive ? "cursor-move" : ""}`}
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
};
