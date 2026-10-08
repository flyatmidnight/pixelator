import React from "react";
import { CropBox } from "@/types";
import { getMediaWidth, getMediaHeight } from "@/utils/media";
import { ResizeHandles } from "./ResizeHandles";

interface CropOverlayProps {
  cropBox: CropBox | null;
  playerRef: React.RefObject<HTMLVideoElement | HTMLImageElement | null>;
  isCropLocked: boolean;
  isPaused: boolean;
  handleCropMouseDown: (e: React.PointerEvent) => void;
  handleCropResizeStart: (e: React.PointerEvent, type: string) => void;
}

export const CropOverlay: React.FC<CropOverlayProps> = ({
  cropBox,
  playerRef,
  isCropLocked,
  isPaused,
  handleCropMouseDown,
  handleCropResizeStart,
}) => {
  if (!cropBox) return null;

  // The handles are now rendered by the shared ResizeHandles component

  const getMediaSize = () => {
    return {
      w: getMediaWidth(playerRef.current),
      h: getMediaHeight(playerRef.current),
    };
  };

  const { w, h } = getMediaSize();

  return (
    <div
      className={`absolute z-[40] border ${isCropLocked ? "border-transparent shadow-[0_0_0_9999px_rgba(0,0,0,0.95)]" : "border-blue-500 shadow-[0_0_0_9999px_rgba(0,0,0,0.6)]"} ${!isCropLocked && isPaused ? "cursor-move" : ""}`}
      style={{
        left: `${(cropBox.x / w) * 100}%`,
        top: `${(cropBox.y / h) * 100}%`,
        width: `${(cropBox.width / w) * 100}%`,
        height: `${(cropBox.height / h) * 100}%`,
        pointerEvents: !isCropLocked && isPaused ? "auto" : "none",
      }}
      onPointerDown={handleCropMouseDown}
    >
      {!isCropLocked && isPaused && (
        <ResizeHandles color="blue" onResizeStart={handleCropResizeStart} />
      )}
    </div>
  );
};
