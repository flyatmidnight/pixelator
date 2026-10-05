import React from "react";
import { CropBox } from "@/types";
import { getMediaWidth, getMediaHeight } from "@/utils/media";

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

  const renderCropHandles = () => {
    const handleSize = 16;
    const offset = -8;
    const handles = [
      {
        type: "t",
        cursor: "ns-resize",
        top: offset,
        left: 0,
        right: 0,
        height: handleSize,
      },
      {
        type: "b",
        cursor: "ns-resize",
        bottom: offset,
        left: 0,
        right: 0,
        height: handleSize,
      },
      {
        type: "l",
        cursor: "ew-resize",
        left: offset,
        top: 0,
        bottom: 0,
        width: handleSize,
      },
      {
        type: "r",
        cursor: "ew-resize",
        right: offset,
        top: 0,
        bottom: 0,
        width: handleSize,
      },
      {
        type: "tl",
        cursor: "nwse-resize",
        top: offset,
        left: offset,
        width: handleSize,
        height: handleSize,
      },
      {
        type: "tr",
        cursor: "nesw-resize",
        top: offset,
        right: offset,
        width: handleSize,
        height: handleSize,
      },
      {
        type: "bl",
        cursor: "nesw-resize",
        bottom: offset,
        left: offset,
        width: handleSize,
        height: handleSize,
      },
      {
        type: "br",
        cursor: "nwse-resize",
        bottom: offset,
        right: offset,
        width: handleSize,
        height: handleSize,
      },
    ];

    return handles.map((h, i) => (
      <div
        key={i}
        className="absolute z-10"
        style={{
          top: h.top,
          left: h.left,
          right: h.right,
          bottom: h.bottom,
          width: h.width,
          height: h.height,
          cursor: h.cursor,
          pointerEvents: "auto",
        }}
        onPointerDown={(e) => handleCropResizeStart(e, h.type)}
      />
    ));
  };

  const getMediaSize = () => {
    return {
      w: getMediaWidth(playerRef.current),
      h: getMediaHeight(playerRef.current),
    };
  };

  const { w, h } = getMediaSize();

  return (
    <div
      className={`absolute border ${isCropLocked ? "border-transparent shadow-[0_0_0_9999px_rgba(0,0,0,0.95)]" : "border-blue-500 shadow-[0_0_0_9999px_rgba(0,0,0,0.6)]"} ${!isCropLocked && isPaused ? "cursor-move" : ""}`}
      style={{
        left: `${(cropBox.x / w) * 100}%`,
        top: `${(cropBox.y / h) * 100}%`,
        width: `${(cropBox.width / w) * 100}%`,
        height: `${(cropBox.height / h) * 100}%`,
        pointerEvents: !isCropLocked && isPaused ? "auto" : "none",
      }}
      onPointerDown={handleCropMouseDown}
    >
      {!isCropLocked && isPaused && renderCropHandles()}
    </div>
  );
};
