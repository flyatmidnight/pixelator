import React from "react";
import { Mask } from "@/types";
import { getMediaWidth, getMediaHeight } from "@/utils/media";

interface MasksOverlayProps {
  masks: Mask[];
  masksContainerRef: React.RefObject<HTMLDivElement>;
  playerRef: React.RefObject<HTMLVideoElement | HTMLImageElement | null>;
  videoRect: { width: number; height: number } | null;
  isPaused: boolean;
  isCropLocked: boolean;
  selectedMaskId: string | null;
  setSelectedMaskId: (id: string | null) => void;
  setMasks: React.Dispatch<React.SetStateAction<Mask[]>>;
  handleMouseDown: (e: React.MouseEvent) => void;
  handleResizeStart: (
    e: React.MouseEvent,
    maskId: string,
    type: string,
  ) => void;
}

export const MasksOverlay: React.FC<MasksOverlayProps> = ({
  masks,
  masksContainerRef,
  playerRef,
  videoRect,
  isPaused,
  isCropLocked,
  selectedMaskId,
  setSelectedMaskId,
  setMasks,
  handleMouseDown,
  handleResizeStart,
}) => {
  if (!videoRect) return null;

  const renderHandles = (maskId: string) => {
    if (selectedMaskId !== maskId || !isCropLocked) return null;
    const handles = [
      { type: "tl", cursor: "nwse-resize", top: -1, left: -1 },
      {
        type: "t",
        cursor: "ns-resize",
        top: -1,
        left: "50%",
        transform: "translateX(-50%)",
      },
      { type: "tr", cursor: "nesw-resize", top: -1, right: -1 },
      {
        type: "l",
        cursor: "ew-resize",
        top: "50%",
        left: -1,
        transform: "translateY(-50%)",
      },
      {
        type: "r",
        cursor: "ew-resize",
        top: "50%",
        right: -1,
        transform: "translateY(-50%)",
      },
      { type: "bl", cursor: "nesw-resize", bottom: -1, left: -1 },
      {
        type: "b",
        cursor: "ns-resize",
        bottom: -1,
        left: "50%",
        transform: "translateX(-50%)",
      },
      { type: "br", cursor: "nwse-resize", bottom: -1, right: -1 },
    ];
    return handles.map((h, i) => (
      <div
        key={i}
        className="absolute border border-green-500 bg-white"
        style={{
          width: 8,
          height: 8,
          top: h.top,
          left: h.left,
          right: h.right,
          bottom: h.bottom,
          transform: h.transform,
          cursor: h.cursor,
          pointerEvents: "auto",
        }}
        onMouseDown={(e) => handleResizeStart(e, maskId, h.type)}
      />
    ));
  };

  return (
    <div ref={masksContainerRef}>
      {masks.map((mask, index) => {
        const media = playerRef.current;
        if (!media) return null;

        const mediaWidth = getMediaWidth(media);
        const mediaHeight = getMediaHeight(media);

        const sx = videoRect.width / mediaWidth;
        const sy = videoRect.height / mediaHeight;
        const dl = mask.x * sx;
        const dt = mask.y * sy;
        const dw = mask.width * sx;
        const dh = mask.height * sy;

        return (
          <div
            key={mask.id}
            className={`pixelator-mask group absolute border transition-colors ${
              isPaused
                ? isCropLocked
                  ? selectedMaskId === mask.id
                    ? "z-10 cursor-move border-green-500 shadow-[0_0_0_1px_rgba(34,197,94,1)]"
                    : "cursor-move border-gray-500/60"
                  : "cursor-not-allowed border-gray-500/60"
                : "border-transparent"
            }`}
            style={{
              left: dl,
              top: dt,
              width: dw,
              height: dh,
              borderRadius: mask.radius
                ? `${(mask.radius / 100) * (Math.min(dw, dh) / 2)}px`
                : 0,
              pointerEvents: isPaused ? "auto" : "none",
            }}
            onDoubleClick={(e) => {
              if (!isCropLocked) return;
              e.stopPropagation();
              setMasks((prev) => prev.filter((m) => m.id !== mask.id));
              if (selectedMaskId === mask.id) setSelectedMaskId(null);
            }}
            onMouseDown={(e) => {
              if (!isCropLocked) {
                e.stopPropagation();
                e.preventDefault();
                return;
              }
              e.stopPropagation();
              handleMouseDown(e);
            }}
          >
            {isPaused && !isCropLocked && (
              <div
                className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 backdrop-blur-[2px] transition-opacity group-hover:opacity-100"
                style={{ borderRadius: "inherit" }}
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-900/90 text-white shadow-lg">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect
                      x="3"
                      y="11"
                      width="18"
                      height="11"
                      rx="2"
                      ry="2"
                    ></rect>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                  </svg>
                </div>
              </div>
            )}
            {isPaused && (
              <>
                <div className="pointer-events-none absolute left-1 top-1 rounded bg-blue-600 px-1 py-0.5 text-[9px] font-bold leading-none text-white opacity-90 shadow-sm">
                  {index + 1}
                </div>
                {isCropLocked && (
                  <button
                    className="absolute -right-2 -top-2 z-50 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-white opacity-0 shadow-sm transition-opacity hover:bg-red-400 group-hover:opacity-100"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMasks((prev) => prev.filter((m) => m.id !== mask.id));
                      if (selectedMaskId === mask.id) setSelectedMaskId(null);
                    }}
                  >
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <line x1="18" y1="6" x2="6" y2="18"></line>
                      <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                  </button>
                )}
                {renderHandles(mask.id)}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
};
